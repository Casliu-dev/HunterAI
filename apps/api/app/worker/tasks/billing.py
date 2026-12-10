"""Tasks Celery: billing (renovação de cotas, webhooks Stripe)."""

import logging
from datetime import UTC, datetime

import stripe
from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models import Plan, Subscription, SubscriptionStatus, User
from app.services import credits
from app.worker.celery_app import celery_app

logger = logging.getLogger(__name__)

stripe.api_key = settings.stripe_secret_key

# Mapeamento de price_id do Stripe para plano interno
STRIPE_PRICE_TO_PLAN: dict[str, Plan] = {}
if settings.stripe_price_starter:
    STRIPE_PRICE_TO_PLAN[settings.stripe_price_starter] = Plan.STARTER
if settings.stripe_price_pro:
    STRIPE_PRICE_TO_PLAN[settings.stripe_price_pro] = Plan.PRO


@celery_app.task(bind=True)
def renew_plan_quotas(self) -> dict:
    """Renova a cota mensal de todos os usuários ativos.

    Roda via beat schedule (03:00 UTC). Em produção, idealmente
    sincroniza com o ciclo do Stripe (current_period_end).
    """
    db = SessionLocal()
    try:
        users = db.query(User).filter(User.is_active.is_(True)).all()
        renewed = 0
        for user in users:
            credits.grant_plan_quota(db, user, reason="monthly_renewal")
            renewed += 1
        db.commit()
        return {"status": "done", "renewed": renewed}
    except Exception as exc:
        db.rollback()
        return {"status": "failed", "error": str(exc)}
    finally:
        db.close()


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def handle_stripe_webhook(self, event_type: str, event_data: dict) -> dict:
    """Processa webhook do Stripe (assinatura verificada no endpoint HTTP).

    Eventos principais:
    - invoice.payment_succeeded → renova cota / upgrade plan
    - customer.subscription.updated → sincroniza status/plan
    - customer.subscription.deleted → downgrade para FREE
    - invoice.payment_failed → marca past_due, notifica usuário
    """
    db = SessionLocal()
    try:
        if event_type == "invoice.payment_succeeded":
            return _handle_payment_succeeded(db, event_data)
        elif event_type == "customer.subscription.updated":
            return _handle_subscription_updated(db, event_data)
        elif event_type == "customer.subscription.deleted":
            return _handle_subscription_deleted(db, event_data)
        elif event_type == "invoice.payment_failed":
            return _handle_payment_failed(db, event_data)
        else:
            logger.info(f"Evento Stripe não tratado: {event_type}")
            return {"status": "ignored", "event_type": event_type}
    except Exception as exc:
        logger.exception(f"Erro ao processar webhook {event_type}")
        # Retry com backoff exponencial
        raise self.retry(exc=exc) from exc
    finally:
        db.close()


def _handle_payment_succeeded(db, event_data: dict) -> dict:
    """Processa pagamento bem-sucedido (renovação ou primeira cobrança)."""
    invoice = event_data
    customer_id = invoice.get("customer")
    subscription_id = invoice.get("subscription")

    if not customer_id or not subscription_id:
        return {"status": "skipped", "reason": "missing customer or subscription"}

    # Busca usuário pelo stripe_customer_id
    user = db.execute(
        select(User).where(User.stripe_customer_id == customer_id)
    ).scalar_one_or_none()

    if not user:
        logger.warning(f"Usuário não encontrado para customer {customer_id}")
        return {"status": "skipped", "reason": "user not found"}

    # Busca a assinatura no Stripe para pegar o price_id atual
    try:
        stripe_sub = stripe.Subscription.retrieve(subscription_id)
    except stripe.error.StripeError as exc:
        logger.error(f"Erro ao buscar subscription {subscription_id}: {exc}")
        raise

    # Determina o plano pelo price_id do item da assinatura
    price_id = None
    for item in stripe_sub["items"]["data"]:
        price_id = item["price"]["id"]
        break

    new_plan = STRIPE_PRICE_TO_PLAN.get(price_id)
    if not new_plan:
        logger.warning(f"Price ID não mapeado: {price_id}")
        new_plan = Plan.FREE

    # Atualiza ou cria subscription local
    sub = db.execute(
        select(Subscription).where(
            Subscription.stripe_subscription_id == subscription_id
        )
    ).scalar_one_or_none()

    current_period_end = None
    if stripe_sub.get("current_period_end"):
        current_period_end = datetime.fromtimestamp(stripe_sub["current_period_end"], UTC)

    if sub:
        # Atualiza existente
        old_plan = sub.plan
        sub.plan = new_plan.value
        sub.stripe_price_id = price_id or ""
        sub.status = SubscriptionStatus(stripe_sub["status"])
        sub.current_period_end = current_period_end
        sub.cancel_at_period_end = stripe_sub.get("cancel_at_period_end", False)

        # Se mudou de plano, credita a diferença (upgrade) ou cobra (downgrade na próxima renovação)
        if old_plan != new_plan.value:
            _handle_plan_change(db, user, old_plan, new_plan.value)
    else:
        # Cria nova subscription
        sub = Subscription(
            user_id=user.id,
            stripe_subscription_id=subscription_id,
            stripe_price_id=price_id or "",
            plan=new_plan.value,
            status=SubscriptionStatus(stripe_sub["status"]),
            current_period_end=current_period_end,
            cancel_at_period_end=stripe_sub.get("cancel_at_period_end", False),
        )
        db.add(sub)
        # Primeira vez: credita a cota do plano
        credits.grant_plan_quota(db, user, reason=f"subscription_start_{new_plan.value}")

    # Atualiza plano do usuário
    user.plan = new_plan

    db.commit()
    return {"status": "done", "action": "payment_succeeded", "plan": new_plan.value}


def _handle_subscription_updated(db, event_data: dict) -> dict:
    """Sincroniza status/plano da assinatura."""
    stripe_sub = event_data
    subscription_id = stripe_sub["id"]
    customer_id = stripe_sub.get("customer")

    if not customer_id:
        return {"status": "skipped", "reason": "missing customer"}

    user = db.execute(
        select(User).where(User.stripe_customer_id == customer_id)
    ).scalar_one_or_none()

    if not user:
        logger.warning(f"Usuário não encontrado para customer {customer_id}")
        return {"status": "skipped", "reason": "user not found"}

    # Determina plano pelo price_id
    price_id = None
    for item in stripe_sub["items"]["data"]:
        price_id = item["price"]["id"]
        break

    new_plan = STRIPE_PRICE_TO_PLAN.get(price_id)
    if not new_plan:
        new_plan = Plan.FREE

    sub = db.execute(
        select(Subscription).where(
            Subscription.stripe_subscription_id == subscription_id
        )
    ).scalar_one_or_none()

    current_period_end = None
    if stripe_sub.get("current_period_end"):
        current_period_end = datetime.fromtimestamp(stripe_sub["current_period_end"], UTC)

    old_plan = None
    old_status = None
    if sub:
        old_plan = sub.plan
        old_status = sub.status.value
        sub.plan = new_plan.value
        sub.stripe_price_id = price_id or ""
        sub.status = SubscriptionStatus(stripe_sub["status"])
        sub.current_period_end = current_period_end
        sub.cancel_at_period_end = stripe_sub.get("cancel_at_period_end", False)
    else:
        sub = Subscription(
            user_id=user.id,
            stripe_subscription_id=subscription_id,
            stripe_price_id=price_id or "",
            plan=new_plan.value,
            status=SubscriptionStatus(stripe_sub["status"]),
            current_period_end=current_period_end,
            cancel_at_period_end=stripe_sub.get("cancel_at_period_end", False),
        )
        db.add(sub)

    # Se plano mudou, processa
    if old_plan and old_plan != new_plan.value:
        _handle_plan_change(db, user, old_plan, new_plan.value)

    # Se status mudou para active vindo de past_due/incomplete, credita cota
    if old_status and old_status != "active" and stripe_sub["status"] == "active":
        credits.grant_plan_quota(db, user, reason=f"subscription_reactivated_{new_plan.value}")

    user.plan = new_plan
    db.commit()
    return {"status": "done", "action": "subscription_updated", "plan": new_plan.value}


def _handle_subscription_deleted(db, event_data: dict) -> dict:
    """Downgrade para FREE quando assinatura é cancelada."""
    stripe_sub = event_data
    subscription_id = stripe_sub["id"]
    customer_id = stripe_sub.get("customer")

    if not customer_id:
        return {"status": "skipped", "reason": "missing customer"}

    user = db.execute(
        select(User).where(User.stripe_customer_id == customer_id)
    ).scalar_one_or_none()

    if not user:
        logger.warning(f"Usuário não encontrado para customer {customer_id}")
        return {"status": "skipped", "reason": "user not found"}

    sub = db.execute(
        select(Subscription).where(
            Subscription.stripe_subscription_id == subscription_id
        )
    ).scalar_one_or_none()

    if sub:
        sub.status = SubscriptionStatus.CANCELED
        sub.cancel_at_period_end = True

    # Downgrade para FREE - não remove créditos existentes, só não renova mais
    old_plan = user.plan
    user.plan = Plan.FREE

    db.commit()
    logger.info(
        f"Subscription {subscription_id} cancelada, "
        f"usuário {user.id} downgrade {old_plan} -> FREE"
    )
    return {"status": "done", "action": "subscription_deleted", "old_plan": old_plan.value}


def _handle_payment_failed(db, event_data: dict) -> dict:
    """Marca assinatura como past_due."""
    invoice = event_data
    customer_id = invoice.get("customer")
    subscription_id = invoice.get("subscription")

    if not customer_id or not subscription_id:
        return {"status": "skipped", "reason": "missing customer or subscription"}

    user = db.execute(
        select(User).where(User.stripe_customer_id == customer_id)
    ).scalar_one_or_none()

    if not user:
        return {"status": "skipped", "reason": "user not found"}

    sub = db.execute(
        select(Subscription).where(
            Subscription.stripe_subscription_id == subscription_id
        )
    ).scalar_one_or_none()

    if sub:
        sub.status = SubscriptionStatus.PAST_DUE

    db.commit()
    # TODO: enviar notificação por e-mail/push para o usuário
    logger.warning(f"Pagamento falhou para subscription {subscription_id}, user {user.id}")
    return {"status": "done", "action": "payment_failed"}


def _handle_plan_change(db, user: User, old_plan: str, new_plan: str) -> None:
    """Processa mudança de plano (upgrade/downgrade).

    Upgrade: credita a diferença entre nova e antiga cota (proporcional
    ao tempo restante seria ideal, mas simplificado).
    Downgrade: não remove créditos já creditados; só afeta próxima renovação.
    """
    try:
        old_quota = credits.PLAN_QUOTA.get(Plan(old_plan), 0)
        new_quota = credits.PLAN_QUOTA.get(Plan(new_plan), 0)

        if new_quota > old_quota:
            # Upgrade: credita a diferença
            delta = new_quota - old_quota
            credits._append(db, user.id, delta, f"upgrade_{old_plan}_to_{new_plan}")
            logger.info(
                f"Upgrade {old_plan} -> {new_plan}: "
                f"creditados {delta} créditos para user {user.id}"
            )
        elif new_quota < old_quota:
            # Downgrade: loga mas não debita (créditos já pagos ficam)
            logger.info(
                f"Downgrade {old_plan} -> {new_plan}: "
                f"créditos mantidos para user {user.id}"
            )
    except Exception as exc:
        logger.exception(f"Erro ao processar mudança de plano: {exc}")
import sys

sys.path.insert(0, '.')

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import Plan, User

# Hash gerado com bcrypt direto: bcrypt.hashpw(b'admin123', bcrypt.gensalt())
PASSWORD_HASH = "$2b$12$G.znixZa3Zk9Uuzn2GrSzO.tuH4XQ0VjjQw8z6hkbjQWlBn8AW0G6"

db = SessionLocal()
existing = db.execute(select(User).where(User.email == 'admin@hunterai.com.br')).scalar_one_or_none()
if existing:
    print('User already exists:', existing.id)
else:
    user = User(
        email='admin@hunterai.com.br',
        name='Admin',
        password_hash=PASSWORD_HASH,
        is_verified=True,
        plan=Plan.PRO,
    )
    db.add(user)
    db.commit()
    print('Admin created:', user.id)
    print('Email: admin@hunterai.com.br')
    print('Senha: admin123')
    print('Plano: PRO (60.000 créditos/mês)')

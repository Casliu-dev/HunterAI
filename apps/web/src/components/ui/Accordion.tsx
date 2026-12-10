"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronDown } from "lucide-react"

interface AccordionProps {
  children: React.ReactNode
  className?: string
  type?: "single" | "multiple"
  value?: string | string[]
  onValueChange?: (value: string | string[]) => void
  defaultValue?: string | string[]
}

const Accordion = React.forwardRef<HTMLDivElement, AccordionProps>(
  ({ className, children, type = "single", value, onValueChange, defaultValue, ...props }, ref) => {
    const [openItems, setOpenItems] = React.useState<string | string[]>(() => {
      if (value !== undefined) return value
      if (defaultValue !== undefined) return defaultValue
      return type === "single" ? "" : []
    })

    const controlled = value !== undefined

    const handleToggle = (itemValue: string) => {
      if (controlled) {
        onValueChange?.(type === "single" ? itemValue :
          (value as string[]).includes(itemValue)
            ? (value as string[]).filter(v => v !== itemValue)
            : [...(value as string[]), itemValue]
        )
      } else {
        if (type === "single") {
          setOpenItems(prev => prev === itemValue ? "" : itemValue)
        } else {
          setOpenItems(prev => {
            const arr = prev as string[]
            return arr.includes(itemValue)
              ? arr.filter(v => v !== itemValue)
              : [...arr, itemValue]
          })
        }
      }
    }

    const isOpen = (itemValue: string) => {
      const items = controlled ? value : openItems
      return type === "single" ? items === itemValue : (items as string[]).includes(itemValue)
    }

    return (
      <div ref={ref} className={cn("space-y-2", className)} {...props}>
        {React.Children.map(children, (child) => {
          if (!React.isValidElement(child)) return child
          return React.cloneElement(child, {
            isOpen: isOpen((child.props as any).value),
            onToggle: () => handleToggle((child.props as any).value)
          } as any)
        })}
      </div>
    )
  }
)
Accordion.displayName = "Accordion"

interface AccordionItemProps {
  value: string
  children: React.ReactNode
  className?: string
  isOpen?: boolean
  onToggle?: () => void
}

const AccordionItem = React.forwardRef<HTMLDivElement, AccordionItemProps>(
  ({ className, children, value, isOpen, onToggle, ...props }, ref) => {
    return (
      <div ref={ref} className={cn("border rounded-lg overflow-hidden", className)} {...props}>
        {React.Children.map(children, (child) => {
          if (!React.isValidElement(child)) return child
          return React.cloneElement(child, {
            isOpen,
            onToggle,
            itemValue: value
          } as any)
        })}
      </div>
    )
  }
)
AccordionItem.displayName = "AccordionItem"

interface AccordionTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  isOpen?: boolean
  onToggle?: () => void
  itemValue?: string
}

const AccordionTrigger = React.forwardRef<HTMLButtonElement, AccordionTriggerProps>(
  ({ className, children, isOpen, onToggle, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          "flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
          className
        )}
        onClick={onToggle}
        {...props}
      >
        <span>{children}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform duration-200 shrink-0 ml-4",
            isOpen && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>
    )
  }
)
AccordionTrigger.displayName = "AccordionTrigger"

interface AccordionContentProps {
  children: React.ReactNode
  className?: string
  isOpen?: boolean
  itemValue?: string
}

const AccordionContent = React.forwardRef<HTMLDivElement, AccordionContentProps>(
  ({ className, children, isOpen, ...props }, ref) => {
    if (!isOpen) return null

    return (
      <div
        ref={ref}
        className={cn("px-4 pb-4 text-sm text-muted-foreground animate-in fade-in-80 slide-in-from-top-2", className)}
        {...props}
      >
        {children}
      </div>
    )
  }
)
AccordionContent.displayName = "AccordionContent"

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

interface SegmentedAccordionTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  isActive?: boolean
  onClick?: () => void
  itemValue?: string
}

const SegmentedAccordionTrigger = React.forwardRef<HTMLButtonElement, SegmentedAccordionTriggerProps>(
  ({ className, children, isActive, onClick, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          "flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-all border-2",
          isActive
            ? "border-primary bg-primary/5 text-primary"
            : "border-input hover:border-primary/50 text-muted-foreground",
          className
        )}
        onClick={onClick}
        {...props}
      >
        {children}
      </button>
    )
  }
)
SegmentedAccordionTrigger.displayName = "SegmentedAccordionTrigger"

interface SegmentedAccordionContentProps {
  children: React.ReactNode
  className?: string
  isActive?: boolean
  itemValue?: string
}

const SegmentedAccordionContent = React.forwardRef<HTMLDivElement, SegmentedAccordionContentProps>(
  ({ className, children, isActive, ...props }, ref) => {
    if (!isActive) return null

    return (
      <div
        ref={ref}
        className={cn(
          "mt-2 overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-top-2",
          className
        )}
        {...props}
      >
        <div className="bg-background border border-input rounded-lg p-4 shadow-sm">
          {children}
        </div>
      </div>
    )
  }
)
SegmentedAccordionContent.displayName = "SegmentedAccordionContent"

interface SegmentedAccordionItemProps {
  value: string
  children: React.ReactNode
  className?: string
}

interface SegmentedAccordionProps {
  children: React.ReactNode
  value: string
  onValueChange: (value: string) => void
  className?: string
}

const SegmentedAccordion = React.forwardRef<HTMLDivElement, SegmentedAccordionProps>(
  ({ className, children, value, onValueChange, ...props }, ref) => {
    // Extract triggers and contents from children
    const items = React.Children.toArray(children).filter(React.isValidElement) as React.ReactElement<SegmentedAccordionItemProps>[]

    return (
      <div ref={ref} className={cn("w-full", className)} {...props}>
        {/* Triggers row - flex container for side-by-side buttons */}
        <div className="flex gap-2 mb-2" role="tablist">
          {items.map((item) => {
            const itemValue = item.props.value
            const isActive = itemValue === value
            const trigger = React.Children.toArray(item.props.children).find(
              (child) => React.isValidElement(child) && child.type === SegmentedAccordionTrigger
            )

            if (!trigger) return null

            return React.cloneElement(trigger as React.ReactElement<SegmentedAccordionTriggerProps>, {
              key: itemValue,
              isActive,
              onClick: () => onValueChange(itemValue),
              role: "tab",
              "aria-selected": isActive,
              "aria-controls": `panel-${itemValue}`,
              id: `tab-${itemValue}`,
            })
          })}
        </div>

        {/* Active content panel */}
        <div role="tabpanel" id={`panel-${value}`} aria-labelledby={`tab-${value}`}>
          {items.map((item) => {
            const itemValue = item.props.value
            const isActive = itemValue === value
            if (!isActive) return null

            const content = React.Children.toArray(item.props.children).find(
              (child) => React.isValidElement(child) && child.type === SegmentedAccordionContent
            )

            if (!content) return null

            return React.cloneElement(content as React.ReactElement<SegmentedAccordionContentProps>, {
              key: itemValue,
              isActive: true,
            })
          })}
        </div>
      </div>
    )
  }
)
SegmentedAccordion.displayName = "SegmentedAccordion"

interface SegmentedAccordionItemProps {
  value: string
  children: React.ReactNode
  className?: string
  isActive?: boolean
  onClick?: () => void
}

const SegmentedAccordionItem = React.forwardRef<HTMLDivElement, SegmentedAccordionItemProps>(
  ({ className, children, value, isActive, onClick, ...props }, ref) => {
    return (
      <div ref={ref} className={cn("relative", className)} {...props}>
        {React.Children.map(children, (child) => {
          if (!React.isValidElement(child)) return child
          return React.cloneElement(child, {
            isActive,
            onClick,
            itemValue: value
          } as any)
        })}
      </div>
    )
  }
)
SegmentedAccordionItem.displayName = "SegmentedAccordionItem"

export { SegmentedAccordion, SegmentedAccordionItem, SegmentedAccordionTrigger, SegmentedAccordionContent }
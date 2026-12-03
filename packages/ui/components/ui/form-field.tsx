import * as React from "react"

import { cn } from "../../utils"
import { Label } from "./label"

export interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string
  htmlFor?: string
  required?: boolean
  error?: string
  hint?: string
}

/**
 * Plain composition wrapper (label + error/hint text) — no form library
 * (react-hook-form/zod) is in the monorepo yet, so this stays a simple
 * layout primitive rather than a schema-bound form component.
 */
const FormField = React.forwardRef<HTMLDivElement, FormFieldProps>(
  ({ className, label, htmlFor, required, error, hint, children, ...props }, ref) => (
    <div ref={ref} className={cn("space-y-1.5", className)} {...props}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
)
FormField.displayName = "FormField"

export { FormField }

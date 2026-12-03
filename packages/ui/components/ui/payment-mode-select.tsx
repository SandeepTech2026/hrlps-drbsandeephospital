import * as React from "react"

import { cn } from "../../utils"

/**
 * The payment modes the billing API accepts. Keep in step with PAYMENT_MODES
 * in apps/api/src/utils/validation.ts.
 */
export const PAYMENT_MODE_OPTIONS = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "DEBIT_CARD", label: "Debit card" },
  { value: "CREDIT_CARD", label: "Credit card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
] as const

export type PaymentModeValue = (typeof PAYMENT_MODE_OPTIONS)[number]["value"]

/** Display name for a stored payment mode; unknown or empty values read as "Not recorded". */
export function paymentModeLabel(value: string | null | undefined): string {
  if (!value) return "Not recorded"
  return PAYMENT_MODE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

const REFERENCE_HINTS: Record<Exclude<PaymentModeValue, "CASH">, string> = {
  UPI: "UPI transaction ID",
  DEBIT_CARD: "Last 4 digits or slip number",
  CREDIT_CARD: "Last 4 digits or slip number",
  BANK_TRANSFER: "Bank reference number",
}

export interface PaymentModeSelectProps {
  /** The chosen mode, or "" while nothing is chosen. There is deliberately no default. */
  mode: PaymentModeValue | ""
  onModeChange: (mode: PaymentModeValue) => void
  reference: string
  onReferenceChange: (reference: string) => void
  disabled?: boolean
  className?: string
}

/**
 * Payment mode picker for every billing screen. The cashier must pick a mode
 * explicitly: a pre-selected "Cash" would be accepted without thought and
 * make the cash drawer impossible to reconcile. Non-cash modes offer an
 * optional reference field.
 */
export function PaymentModeSelect({ mode, onModeChange, reference, onReferenceChange, disabled, className }: PaymentModeSelectProps) {
  const referenceId = React.useId()

  return (
    <div className={cn("space-y-3", className)}>
      <div>
        <p className="mb-2 text-sm font-medium">Payment mode</p>
        <div role="radiogroup" aria-label="Payment mode" className="flex flex-wrap gap-2">
          {PAYMENT_MODE_OPTIONS.map((option) => {
            const selected = mode === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => {
                  onModeChange(option.value)
                  if (option.value === "CASH") onReferenceChange("")
                }}
                className={cn(
                  "h-10 rounded-md border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background hover:bg-accent hover:text-accent-foreground"
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {mode !== "" && mode !== "CASH" && (
        <div>
          <label htmlFor={referenceId} className="mb-1 block text-sm font-medium">
            Reference <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id={referenceId}
            type="text"
            value={reference}
            maxLength={64}
            disabled={disabled}
            placeholder={REFERENCE_HINTS[mode]}
            onChange={(event) => onReferenceChange(event.target.value)}
            className="flex h-10 w-full max-w-sm rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
      )}
    </div>
  )
}

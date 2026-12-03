import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { formatDateTime, formatRupees, hospitalAddressLine, type HospitalDetails } from "./format"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

export interface PrintBillLine {
  description: string
  /** Shown in its own column when any line has one. */
  quantity?: number
  amount: number
}

export interface PrintBillOptions {
  /** The hospital's own details from GET /api/hospital. Without them the bill prints with no letterhead. */
  hospital: HospitalDetails | null | undefined
  title: string
  patient: { name: string; code?: string | null; mobile?: string | null }
  bill: {
    billNumber: string
    date: string | number | Date
    paymentMode?: string | null
    collectedBy?: string | null
    doctor?: string | null
  }
  items: PrintBillLine[]
  totalAmount: number
  /** Print the drug licence number under the letterhead (pharmacy bills). */
  showDrugLicence?: boolean
}

/**
 * Opens a printable bill in a new window. Every value is escaped, and the
 * letterhead is the hospital's own: nothing is printed that the owner did
 * not enter in Settings.
 */
export function printBill(options: PrintBillOptions) {
  const { hospital, title, patient, bill, items, totalAmount, showDrugLicence } = options
  const showQuantity = items.some((item) => item.quantity !== undefined)

  const addressLine = hospital ? hospitalAddressLine(hospital) : ""
  const separator = " &nbsp;|&nbsp; "
  const joinEscaped = (parts: Array<string | false | null | undefined>) =>
    parts.filter((part): part is string => Boolean(part)).map(escapeHtml).join(separator)
  const contactLine = hospital
    ? joinEscaped([hospital.phone && `Phone: ${hospital.phone}`, hospital.email && `Email: ${hospital.email}`])
    : ""
  const numbers = hospital
    ? joinEscaped([
        hospital.registrationNumber && `Regn. No: ${hospital.registrationNumber}`,
        hospital.gstin && `GSTIN: ${hospital.gstin}`,
        showDrugLicence && hospital.drugLicenceNumber && `Drug Licence No: ${hospital.drugLicenceNumber}`,
      ])
    : ""

  const letterhead = hospital?.name
    ? `<div class="header">
          <div class="hospital-name">${escapeHtml(hospital.name)}</div>
          ${addressLine ? `<div>${escapeHtml(addressLine)}</div>` : ""}
          ${contactLine ? `<div>${contactLine}</div>` : ""}
          ${numbers ? `<div>${numbers}</div>` : ""}
        </div>`
    : ""

  const detail = (label: string, value: string | null | undefined, bold = false) =>
    value ? `<div>${label}: ${bold ? `<b>${escapeHtml(value)}</b>` : escapeHtml(value)}</div>` : ""

  const html = `
    <html>
      <head>
        <title>${escapeHtml(title)} ${escapeHtml(bill.billNumber)}</title>
        <style>
          body { font-family: Arial, Helvetica, sans-serif; padding: 40px; color: #222; }
          .header { text-align: center; border-bottom: 2px solid #222; padding-bottom: 14px; margin-bottom: 24px; font-size: 12px; color: #444; line-height: 1.5; }
          .hospital-name { font-size: 24px; font-weight: bold; color: #000; }
          .title { text-align: center; font-size: 18px; font-weight: bold; margin-bottom: 24px; text-transform: uppercase; letter-spacing: 1px; }
          .details-grid { display: flex; justify-content: space-between; margin-bottom: 24px; font-size: 14px; }
          .details-col { width: 48%; }
          .details-col div { margin-bottom: 5px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px; }
          th, td { border-bottom: 1px solid #ccc; padding: 8px 10px; text-align: left; }
          th { background: #f0f0f0; }
          .text-right { text-align: right; }
          .totals { text-align: right; font-size: 18px; font-weight: bold; margin-top: 12px; }
          .foot { margin-top: 40px; font-size: 12px; text-align: center; color: #666; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        ${letterhead}

        <div class="title">${escapeHtml(title)}</div>

        <div class="details-grid">
          <div class="details-col">
            <strong>Patient</strong><hr style="margin: 5px 0 10px;"/>
            ${detail("Name", patient.name, true)}
            ${detail("Patient ID", patient.code)}
            ${detail("Mobile", patient.mobile)}
            ${detail("Doctor", bill.doctor)}
          </div>
          <div class="details-col">
            <strong>Bill</strong><hr style="margin: 5px 0 10px;"/>
            ${detail("Bill No", bill.billNumber, true)}
            ${detail("Date", formatDateTime(bill.date))}
            ${detail("Paid by", bill.paymentMode)}
            ${detail("Collected by", bill.collectedBy)}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Particulars</th>
              ${showQuantity ? `<th class="text-right">Qty</th>` : ""}
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.description)}</td>
                ${showQuantity ? `<td class="text-right">${item.quantity ?? ""}</td>` : ""}
                <td class="text-right">${formatRupees(item.amount)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>

        <div class="totals">Total: ${formatRupees(totalAmount)}</div>

        <div class="foot">
          ${hospital?.receiptNote ? `<div style="margin-bottom: 6px;">${escapeHtml(hospital.receiptNote)}</div>` : ""}
          This is a computer-generated bill.
        </div>
      </body>
    </html>
  `

  const printWindow = window.open("", "_blank")
  if (printWindow) {
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 250)
  }
}

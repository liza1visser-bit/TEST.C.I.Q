# TEST_I.Q – C.IQ test build

A simplified CaterIQ test: free login, Events and Super Admin.

- **Login** (`login.html`): any name and email; stored in the browser only (no real accounts yet).
- **Super Admin** → Ingredients lookup: the Master list, loaded from `8.1_EXAMPLES_05Dec-A.xlsx` (17 items, VAT registered). Search, filter by type, add, edit, activate/deactivate.
- **Events** → each event has a **Line Items** accordion with:
  - **#10 Master Line Items**: smart type search over the Super Admin list (ID, item, category). Picks bring in pack size, yields, cost and VAT codes.
  - **#11 Free Text Line Items**: the user's own items (staffing, transport, etc.). These are **not** written to the Super Admin list.

## Calculations (per line, amounts Incl. VAT unless "Net")
- Cost per Unit = Purchase/Produced Cost ÷ pack Qty when the Unit of Measure is `each`, otherwise the Purchase/Produced Cost.
- Unit = `each` when the UoM is each, otherwise the Purchase Unit Type.
- Qty Portions = yield for the chosen portion size × Qty.
- Total Paid = Cost per Unit × Qty · VAT Claimable = Total Paid × rate ÷ (100 + rate) · Net Cost = Total Paid − VAT Claimable.
- Charge: type a Charge per Unit **or** a Total Charge; the other is worked out. VAT on Charge = Total Charge × rate ÷ (100 + rate) · Net Charge = Total Charge − VAT on Charge.
- Section totals and an event total, with Profit (Excl. VAT) = Net Charge − Net Cost and Profit % = Profit ÷ Net Charge (green ≥ 40% target, amber ≥ 25% minimum, red below).
- **Save event** button at the top: edits stay unsaved until it is pressed; leaving with unsaved changes asks first.
- **+ Add Master Line Item** under the master table opens a smart search to add a line.

## Run
Plain HTML/CSS/JS, no build step. Open `index.html`, or enable GitHub Pages (Settings → Pages → branch `main`, root).
Data is saved in the browser's localStorage.

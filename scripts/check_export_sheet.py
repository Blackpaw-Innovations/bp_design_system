"""Round trip for exportSheet (v1.54.0): open the files check-export-sheet.mts wrote with openpyxl and check them."""
import datetime as dt, os, sys, tempfile
from openpyxl import load_workbook

out = os.environ.get("OUT") or tempfile.gettempdir()
wb = load_workbook(os.path.join(out, "export-check.xlsx"))
assert wb.sheetnames == ["Summary", "Charges  Nov Dec", "Summary 2"], wb.sheetnames
ws = wb["Summary"]
assert ws["A1"].value == "Kilimani Heights Ltd" and ws["A1"].font.b
assert ws["A2"].value == "Receivables: Summary"
assert ws["A3"].value == "1 Nov 2026 to 30 Nov 2026 · Status: All"
assert ws["A4"].value == "Generated 2 Dec 2026, 10:05 by Jane Wanjiru"
assert [c.value for c in ws[6]] == ["Invoice", "Tenant", "Due", "Amount (KES)", "Status"]
assert ws["A6"].fill.fgColor.rgb == "FFF5C400" and ws["A6"].font.color.rgb == "FF111827", "yellow header gets dark text"
assert ws.freeze_panes == "A7" and ws.auto_filter.ref == "A6:E9"
# ids stay text with leading zeros; a formula-looking string is plain text
assert ws["A7"].value == "000123" and ws["A7"].data_type == "s"
assert ws["B7"].value == '=HYPERLINK("http://x","click")' and ws["B7"].data_type == "s", "no formula injection"
assert ws["B8"].value == "Wanjiru & Sons <Ltd>"
# real dates and money numbers
assert ws["C7"].value == dt.datetime(2026, 11, 5) and ws["C7"].number_format == "d mmm yyyy"
assert ws["C9"].value is None
assert ws["D7"].value == 25000 and ws["D8"].value == 1250.5 and ws["D9"].value == -350
assert ws["D7"].number_format == "#,##0.00"
# SUBTOTAL total row (adds up after filtering)
assert ws["A10"].value == "Total" and ws["D10"].value == "=SUBTOTAL(9,D7:D9)", ws["D10"].value
assert wb["Summary 2"]["A6"].value == "Invoice" and wb["Summary 2"].max_row == 6, "empty tab: header only"
big = load_workbook(os.path.join(out, "export-big.xlsx"))["Big"]
assert "First 10,000 of 10,005 rows" in big["A3"].value
assert big.max_row == 6 + 10000, "capped at 10,000 rows (number columns have no total by default)"
print("export sheet round trip: ok")

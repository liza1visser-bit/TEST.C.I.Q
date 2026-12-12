// Line item calculations. All amounts are Incl. VAT unless named "net".
// Values are kept unrounded and only rounded for display.
(function () {
  const vatPart = (gross, rate) => (rate ? gross * rate / (100 + rate) : 0);

  // Cost per Unit (Incl. VAT): Purchase/Produced Cost ÷ pack Qty when the
  // Unit of Measure is "each", otherwise the whole Purchase/Produced Cost.
  function costPerUnit(cost, packQty, uom) {
    if (cost == null || cost === '') return null;
    if (uom === 'each' && packQty > 0) return cost / packQty;
    return Number(cost);
  }

  // Unit: "each" when the Unit of Measure is each, otherwise the Purchase Unit Type.
  function unitFor(uom, unitType) {
    return uom === 'each' ? 'each' : unitType;
  }

  // Shared cost + charge maths for master and free text lines.
  // line: { cpu, qty, costVat, chargeVat, chargeMode: 'unit'|'total', chargeUnit, chargeTotal }
  function lineTotals(l) {
    const qty = num(l.qty);
    const cpu = l.cpu == null ? null : num(l.cpu);
    const r = {};
    if (cpu != null && qty != null) {
      r.totalPaid = cpu * qty;
      r.vatClaimable = vatPart(r.totalPaid, num(l.costVat) || 0);
      r.netCost = r.totalPaid - r.vatClaimable;
    }
    let cu = null, ct = null;
    if (l.chargeMode === 'total') {
      ct = num(l.chargeTotal);
      if (ct != null && qty) cu = ct / qty;
    } else {
      cu = num(l.chargeUnit);
      if (cu != null && qty != null) ct = cu * qty;
    }
    r.chargeUnit = cu;
    r.chargeTotal = ct;
    if (ct != null) {
      r.vatOnCharge = vatPart(ct, num(l.chargeVat) || 0);
      r.netCharge = ct - r.vatOnCharge;
    }
    return r;
  }

  function sumTotals(list) {
    const keys = ['totalPaid', 'vatClaimable', 'netCost', 'chargeTotal', 'vatOnCharge', 'netCharge'];
    const out = Object.fromEntries(keys.map(k => [k, 0]));
    list.forEach(t => keys.forEach(k => { if (t[k] != null) out[k] += t[k]; }));
    return out;
  }

  function num(v) {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  const fmt = v => (v == null || !Number.isFinite(v) ? '' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  window.Calc = { vatPart, costPerUnit, unitFor, lineTotals, sumTotals, num, fmt };
})();

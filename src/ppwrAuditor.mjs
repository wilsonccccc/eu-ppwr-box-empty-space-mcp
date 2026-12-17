/**
 * Deterministic EU PPWR (Regulation (EU) 2025/40) Art. 10 & Art. 24 Empty Space Ratio
 * and 3D Right-Sizing Box Fleet Optimizer.
 */

const DEFAULT_EU_BOXES = [
  { boxId: 'EU-XS-1', innerLmm: 160, innerWmm: 120, innerHmm: 80 },
  { boxId: 'EU-S-1', innerLmm: 220, innerWmm: 150, innerHmm: 100 },
  { boxId: 'EU-M-1', innerLmm: 300, innerWmm: 220, innerHmm: 140 },
  { boxId: 'EU-L-1', innerLmm: 400, innerWmm: 300, innerHmm: 200 },
  { boxId: 'EU-XL-1', innerLmm: 550, innerWmm: 400, innerHmm: 300 },
];

function sortDesc3(a, b, c) {
  return [Number(a) || 0, Number(b) || 0, Number(c) || 0].sort((x, y) => y - x);
}

function fitsBox(prodDims, boxDims, allowRotation = true) {
  if (allowRotation) {
    const p = sortDesc3(prodDims[0], prodDims[1], prodDims[2]);
    const b = sortDesc3(boxDims[0], boxDims[1], boxDims[2]);
    return p[0] <= b[0] && p[1] <= b[1] && p[2] <= b[2];
  }
  return prodDims[0] <= boxDims[0] && prodDims[1] <= boxDims[1] && prodDims[2] <= boxDims[2];
}

export function auditPpwrVoidRatio(shipments = []) {
  if (!Array.isArray(shipments) || shipments.length === 0) {
    throw new Error('Provide non-empty shipments[] array of { sku, prodLmm, prodWmm, prodHmm, boxId, boxLmm, boxWmm, boxHmm }.');
  }

  const findings = [];
  let over50PctVoidCount = 0;
  let voidSum = 0;

  const skuReports = shipments.map((item, idx) => {
    const sku = String(item?.sku || `SKU-${idx + 1}`).trim();
    const pL = Number(item?.prodLmm) || 0;
    const pW = Number(item?.prodWmm) || 0;
    const pH = Number(item?.prodHmm) || 0;
    const bL = Number(item?.boxLmm) || 0;
    const bW = Number(item?.boxWmm) || 0;
    const bH = Number(item?.boxHmm) || 0;

    if (pL <= 0 || pW <= 0 || pH <= 0 || bL <= 0 || bW <= 0 || bH <= 0) {
      findings.push({
        sku,
        severity: 'CRITICAL',
        rule: 'INVALID_DIMENSIONS_MM',
        detail: `SKU "${sku}" has non-positive product or box millimeter dimensions.`,
      });
      return { sku, valid: false, voidRatioPct: 100 };
    }

    const vProdCm3 = (pL * pW * pH) / 1000.0;
    const vBoxCm3 = (bL * bW * bH) / 1000.0;
    const voidRatioPct = Math.round(((vBoxCm3 - vProdCm3) / vBoxCm3) * 1000) / 10;
    voidSum += voidRatioPct;

    const fits = fitsBox([pL, pW, pH], [bL, bW, bH], true);
    if (!fits) {
      findings.push({
        sku,
        severity: 'CRITICAL',
        rule: 'PRODUCT_EXCEEDS_BOX_DIMENSIONS',
        detail: `SKU "${sku}" (${pL}x${pW}x${pH}mm) cannot physically fit inside "${item?.boxId || 'box'}" (${bL}x${bW}x${bH}mm).`,
      });
    }

    if (item?.voidFillCountsAsProduct === true) {
      findings.push({
        sku,
        severity: 'CRITICAL',
        rule: 'PPWR_ART24_VOIDFILL_CLASSIFICATION_ERROR',
        detail: `SKU "${sku}" marked void-fill (bubble wrap / air pillows / shredded paper) as product volume. Regulation (EU) 2025/40 Art. 24 counts all loose void fill strictly as empty space.`,
      });
    }

    if (voidRatioPct > 50.0) {
      over50PctVoidCount += 1;
      findings.push({
        sku,
        severity: 'HIGH',
        rule: 'PPWR_ART24_OVER_50PCT_VOID_RATIO',
        detail: `SKU "${sku}" inside "${item?.boxId || 'box'}" has ${voidRatioPct}% empty space (>50.0% Art. 24 ceiling; Art. 10 minimization file required since 2026-08-12).`,
      });
    }

    return {
      sku,
      boxId: String(item?.boxId || 'CURRENT'),
      productVolumeCm3: Math.round(vProdCm3 * 10) / 10,
      boxVolumeCm3: Math.round(vBoxCm3 * 10) / 10,
      emptySpaceCm3: Math.round((vBoxCm3 - vProdCm3) * 10) / 10,
      voidRatioPct,
      compliantUnder50Pct: voidRatioPct <= 50.0 && fits,
    };
  });

  const avgVoidRatioPct = Math.round((voidSum / shipments.length) * 10) / 10;
  return {
    skusChecked: shipments.length,
    over50PctVoidCount,
    avgVoidRatioPct,
    skuReports,
    findings,
  };
}

export function optimizeBoxFleet(shipments = [], candidateBoxes = [], { allowRotation = true } = {}) {
  const catalog = Array.isArray(candidateBoxes) && candidateBoxes.length > 0 ? candidateBoxes : DEFAULT_EU_BOXES;
  const sortedCatalog = [...catalog]
    .filter((b) => Number(b?.innerLmm) > 0 && Number(b?.innerWmm) > 0 && Number(b?.innerHmm) > 0)
    .map((b) => ({
      boxId: String(b.boxId || 'BOX'),
      innerLmm: Number(b.innerLmm),
      innerWmm: Number(b.innerWmm),
      innerHmm: Number(b.innerHmm),
      volumeCm3: (Number(b.innerLmm) * Number(b.innerWmm) * Number(b.innerHmm)) / 1000.0,
    }))
    .sort((a, b) => a.volumeCm3 - b.volumeCm3);

  const recommendedCartons = [];
  const findings = [];
  let totalVolumeSavedCm3 = 0;

  for (let i = 0; i < shipments.length; i++) {
    const item = shipments[i];
    const sku = String(item?.sku || `SKU-${i + 1}`).trim();
    const pDims = [Number(item?.prodLmm) || 0, Number(item?.prodWmm) || 0, Number(item?.prodHmm) || 0];
    if (pDims.some((d) => d <= 0)) continue;

    const vProdCm3 = (pDims[0] * pDims[1] * pDims[2]) / 1000.0;
    const currentBoxVol = ((Number(item?.boxLmm) || 0) * (Number(item?.boxWmm) || 0) * (Number(item?.boxHmm) || 0)) / 1000.0;
    const bestFit = sortedCatalog.find((b) => fitsBox(pDims, [b.innerLmm, b.innerWmm, b.innerHmm], allowRotation));

    if (!bestFit) {
      findings.push({
        sku,
        severity: 'WARN',
        rule: 'NO_CATALOG_BOX_FITS_SKU',
        detail: `No box in candidateBoxes fits ${sku} (${pDims.join('x')}mm). Custom mailer/carton spec needed.`,
      });
      recommendedCartons.push({ sku, recommendedBoxId: 'CUSTOM_REQUIRED', optimizedVoidRatioPct: null });
      continue;
    }

    const optVoidPct = Math.round(((bestFit.volumeCm3 - vProdCm3) / bestFit.volumeCm3) * 1000) / 10;
    const savedCm3 = currentBoxVol > 0 ? Math.max(0, Math.round((currentBoxVol - bestFit.volumeCm3) * 10) / 10) : 0;
    totalVolumeSavedCm3 = Math.round((totalVolumeSavedCm3 + savedCm3) * 10) / 10;

    if (optVoidPct > 50.0) {
      findings.push({
        sku,
        severity: 'WARN',
        rule: 'SMALLEST_CATALOG_BOX_STILL_OVER_50PCT',
        detail: `Even best catalog box "${bestFit.boxId}" leaves ${optVoidPct}% empty space (>50%); add intermediate box size or padded poly-mailer.`,
      });
    }

    recommendedCartons.push({
      sku,
      recommendedBoxId: bestFit.boxId,
      innerDimensionsMm: `${bestFit.innerLmm}x${bestFit.innerWmm}x${bestFit.innerHmm}`,
      optimizedVoidRatioPct: optVoidPct,
      meets50PctTarget: optVoidPct <= 50.0,
      savedCartonVolumeCm3: savedCm3,
    });
  }

  return {
    recommendedCartons,
    totalVolumeSavedCm3,
    findings,
  };
}

export async function executePpwrAudit(payload = {}, { mode = 'batch_all', ppeBilling = null } = {}) {
  const findings = [];
  let auditRes = null;
  let optRes = null;

  try {
    const shipments = payload.shipments || [];
    if (mode === 'batch_all' || mode === 'ppwr-void-ratio-audit') {
      if (ppeBilling) {
        const ch = await ppeBilling.charge('ppwr-void-ratio-audit', 1);
        if (ch.eventChargeLimitReached) {
          return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', skusChecked: 0, over50PctVoidCount: 0, avgVoidRatioPct: 0, findings: [] };
        }
      }
      auditRes = auditPpwrVoidRatio(shipments);
      findings.push(...auditRes.findings);
    }

    if (mode === 'batch_all' || mode === 'box-fleet-optimizer') {
      let goOpt = true;
      if (ppeBilling) {
        const ch = await ppeBilling.charge('box-fleet-optimizer', 1);
        if (ch.eventChargeLimitReached) goOpt = false;
      }
      if (goOpt) {
        optRes = optimizeBoxFleet(shipments, payload.candidateBoxes, { allowRotation: payload.allowRotation !== false });
        findings.push(...optRes.findings);
      }
    }
  } catch (err) {
    return {
      mode,
      verdict: 'BLOCK',
      skusChecked: 0,
      over50PctVoidCount: 0,
      avgVoidRatioPct: 0,
      findings: [{ severity: 'CRITICAL', rule: 'PPWR_INPUT_ERROR', detail: err instanceof Error ? err.message : String(err) }],
      regulatoryTimeline: {
        regulation: 'Regulation (EU) 2025/40 (PPWR)',
        art10MinimizationApplicable: '2026-08-12',
        art24EmptySpace50PctDeadline: '2030-01-01 (rules 2028-02)',
      },
    };
  }

  const hasCritOrHigh = findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
  const verdict = hasCritOrHigh ? 'BLOCK' : findings.length > 0 ? 'WARN' : 'PASS';

  return {
    mode,
    verdict,
    skusChecked: auditRes ? auditRes.skusChecked : (payload.shipments || []).length,
    over50PctVoidCount: auditRes ? auditRes.over50PctVoidCount : 0,
    avgVoidRatioPct: auditRes ? auditRes.avgVoidRatioPct : 0,
    ...(auditRes ? { skuReports: auditRes.skuReports } : {}),
    ...(optRes ? { recommendedCartons: optRes.recommendedCartons, totalVolumeSavedCm3: optRes.totalVolumeSavedCm3 } : {}),
    findings,
    regulatoryTimeline: {
      regulation: 'Regulation (EU) 2025/40 (PPWR)',
      art10MinimizationApplicable: '2026-08-12 (packaging minimization & technical file required)',
      art24EmptySpaceRule: '(V_pack - V_prod) / V_pack <= 50% (void fill/bubble wrap counts as empty space; mandatory 2030-01-01)',
    },
    upgradeNote: 'Export EU PPWR Art. 10 Technical Dossiers & multi-SKU CSV templates via $59 Offline Kit at https://tryouraitools.com/kit/',
  };
}

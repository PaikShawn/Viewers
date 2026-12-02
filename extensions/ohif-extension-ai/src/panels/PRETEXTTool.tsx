import React, { useState, useEffect, useMemo } from 'react';

type TimingChoice = 'PRETEXT' | 'POST-TEXT';
type QualityChoice = 'Satisfactory' | 'Suboptimal' | 'Nondiagnostic' | 'Other';
type Polarity = 'Negative' | 'Positive';

type TreeStage =
  | 'root'
  | 'quality'
  | 'tumor'
  | 'segments'
  | 'vasculature'
  | 'annotations'
  | 'report';

interface SectionMap {
  leftLateral: boolean;
  leftMedial: boolean;
  rightAnterior: boolean;
  rightPosterior: boolean;
  caudate: boolean;
}

const FACTORS = ['V', 'P', 'E', 'F', 'R', 'C', 'N', 'M'] as const;
type FactorCode = (typeof FACTORS)[number];

const FACTOR_DETAILS: Record<
  FactorCode,
  {
    title: string;
    subtitle: string;
    options?: string[];
  }
> = {
  V: {
    title: 'V — Hepatic Veins / IVC',
    subtitle: 'Select specific involvement criterion if Positive:',
    options: [
      'Positive (tumor obliterates all 3 first-order hepatic veins or intrahepatic IVC)',
      'Positive (tumor encases >180 degrees of all 3 first-order hepatic veins or intrahepatic IVC)',
      'Positive (thrombus within 1 or more first-order hepatic veins or intrahepatic IVC)',
    ],
  },
  P: {
    title: 'P — Portal Vein',
    subtitle: 'Select specific involvement criterion if Positive:',
    options: [
      'Positive (tumor obliterates both right and left portal veins or main portal vein)',
      'Positive (tumor encases >180 degrees the right and left portal veins or main portal vein)',
      'Positive (thrombus in right, left or main portal vein or cavernous transformation)',
    ],
  },
  E: {
    title: 'E — Extrahepatic Extension',
    subtitle: 'Select specific extension criterion if Positive:',
    options: [
      'Positive (tumor crosses boundaries/tissue planes)',
      'Positive (tumor surrounded >180 degrees by normal tissue)',
      'Positive (at least 1 peritoneal nodule >=10 mm or 2 or more peritoneal nodules >= 5 mm)',
    ],
  },
  F: {
    title: 'F — Multifocality',
    subtitle: 'Select specific multifocality criterion if Positive:',
    options: [
      'Positive (Two or more discrete liver tumors with normal intervening liver tissue)',
    ],
  },
  R: {
    title: 'R — Rupture',
    subtitle: 'Select specific rupture finding if Positive:',
    options: [
      'Positive (peritoneal fluid with internal complexity or septations within fluid)',
      'Positive (high density peritoneal fluid with attenuation >25 HU on CT)',
      'Positive (peritoneal fluid with image characteristics of blood products on MRI)',
      'Positive (heterogeneous peritoneal fluid with echogenic debris on ultrasound)',
      'Positive (peritoneal fluid with visible defect in tumor capsule)',
      'Positive (tumor cells are present within peritoneal fluid)',
      'Positive (rupture diagnosed pathologically at upfront resection [before chemotherapy])',
    ],
  },
  C: {
    title: 'C — Caudate',
    subtitle: 'Caudate lobe (Segment I) involvement status:',
  },
  N: {
    title: 'N — Lymph Nodes',
    subtitle: 'Select specific nodal criterion if Positive:',
    options: [
      'Positive (periportal node >1.5 cm short axis)',
      'Positive (non-periportal LN >1.0 cm short axis)',
      'Positive (lymph node with spherical shape and loss of fatty hilum)',
    ],
  },
  M: {
    title: 'M — Metastases',
    subtitle: 'Select specific metastatic criterion if Positive:',
    options: [
      'Positive (one noncalcified lung nodule >= 5 mm)',
      'Positive (Two or more noncalcified lung nodules, each >= 3 mm)',
      'Positive (pathologically proven metastatic disease)',
    ],
  },
};

const HEPATIC_VEIN_VARIANTS = [
  'Conventional (3 hepatic veins)',
  'Duplicated RHV (vessel closest to MHV insertion on IVC = RHV)',
  'Duplicated MHV (vessel best aligned with mid-gallbladder fossa = MHV)',
  'Duplicated LHV (vessel coursing left of ligamentum teres = LHV)',
  'Common trunk of MHV and LHV (IVC begins at confluence)',
  'Common trunk of MHV and RHV (IVC begins at confluence)',
  'Four major hepatic veins joining IVC (all 4 must be involved for V-positive)',
  'Accessory inferior hepatic vein(s) joining IVC below confluence (not used for sections; need not be involved for V-positive)',
];

const PORTAL_VEIN_VARIANTS = [
  'Conventional bifurcation (right and left portal veins)',
  'Trifurcation (main PV to RAPV, RPPV, and LPV; all 3 must be involved for P-positive)',
  'Early right posterior branch arising from main PV before bifurcation (all 3 must be involved for P-positive)',
];

const GROUP_CHOICES = [
  'I (3 contiguous sections free from tumor)',
  'II (2 contiguous sections free from tumor)',
  'II (Caudate only)',
  'III (only 1 contiguous section free from tumor)',
  'IV (No sections free from tumor)',
];

const UI = {
  bgRoot: '#0b1120',
  bgCard: '#111827',
  bgNode: '#1e293b',
  bgSelected: '#0369a1',
  borderSelected: '#38bdf8',
  borderDefault: '#475569',
  lineColor: '#64748b',
  textWhite: '#ffffff',
  textBright: '#f1f5f9',
  textAccent: '#7dd3fc',
  btnPrimary: '#0284c7',
  posBg: '#7f1d1d',
  posBorder: '#f87171',
  negBg: '#14532d',
  negBorder: '#4ade80',
  warnBg: '#78350f',
  warnBorder: '#fbbf24',
  bgInput: '#020617',
};

export default function PRETEXTTool() {
  const [stage, setStage] = useState<TreeStage>('root');
  const [timing, setTiming] = useState<TimingChoice | null>(null);
  const [quality, setQuality] = useState<QualityChoice | null>(null);
  const [qualityNote, setQualityNote] = useState('');
  const [tumorDesc, setTumorDesc] = useState('');

  const [sections, setSections] = useState<SectionMap>({
    leftLateral: false,
    leftMedial: false,
    rightAnterior: false,
    rightPosterior: false,
    caudate: false,
  });

  const [hepaticAnatomy, setHepaticAnatomy] = useState(HEPATIC_VEIN_VARIANTS[0]);
  const [portalAnatomy, setPortalAnatomy] = useState(PORTAL_VEIN_VARIANTS[0]);

  const [factorIdx, setFactorIdx] = useState(0);
  const [factorPolarity, setFactorPolarity] = useState<Record<FactorCode, Polarity>>({
    V: 'Negative',
    P: 'Negative',
    E: 'Negative',
    F: 'Negative',
    R: 'Negative',
    C: 'Negative',
    N: 'Negative',
    M: 'Negative',
  });

  const [factorSelection, setFactorSelection] = useState<Record<FactorCode, string>>({
    V: FACTOR_DETAILS.V.options![0],
    P: FACTOR_DETAILS.P.options![0],
    E: FACTOR_DETAILS.E.options![0],
    F: FACTOR_DETAILS.F.options![0],
    R: FACTOR_DETAILS.R.options![0],
    C: 'Positive',
    N: FACTOR_DETAILS.N.options![0],
    M: FACTOR_DETAILS.M.options![0],
  });

  const [copied, setCopied] = useState(false);

  const computedGroup = useMemo(() => {
    const ordered = [
      sections.leftLateral,
      sections.leftMedial,
      sections.rightAnterior,
      sections.rightPosterior,
    ];
    const involvedCount = ordered.filter(Boolean).length;

    if (involvedCount === 0) {
      return sections.caudate
        ? 'II (Caudate only)'
        : 'I (3 contiguous sections free from tumor)';
    }
    if (involvedCount === 4) {
      return 'IV (No sections free from tumor)';
    }

    let bestRun = 0;
    let run = 0;
    for (const inv of ordered) {
      if (!inv) {
        run += 1;
        bestRun = Math.max(bestRun, run);
      } else {
        run = 0;
      }
    }

    if (bestRun >= 3) return 'I (3 contiguous sections free from tumor)';
    if (bestRun === 2) return 'II (2 contiguous sections free from tumor)';
    return 'III (only 1 contiguous section free from tumor)';
  }, [sections]);

  const [groupOverride, setGroupOverride] = useState<string | null>(null);
  useEffect(() => {
    setGroupOverride(null);
  }, [computedGroup]);

  const activeGroup = groupOverride ?? computedGroup;
  const activeTiming: TimingChoice = timing ?? 'PRETEXT';
  const activeQuality: QualityChoice = quality ?? 'Satisfactory';

  const formatFactorValue = (code: FactorCode) => {
    if (factorPolarity[code] === 'Negative') return 'Negative';
    if (code === 'C') return 'Positive';
    return factorSelection[code];
  };

  const reportText = useMemo(() => {
    const qualText = `Quality: ${activeQuality}${qualityNote.trim() ? ` (${qualityNote.trim()})` : ''}`;
    return [
      `STRUCTURED REPORT: ${activeTiming}`,
      ``,
      `QUALITY: ${qualText}`,
      ``,
      `PRETEXT or POST-TEXT: ${activeTiming}`,
      ``,
      `Tumor description and size: ${tumorDesc.trim() || '[Enter liver tumor description and size]'}`,
      ``,
      `Liver Segments`,
      `- Left lateral section (II/III) involvement: ${sections.leftLateral ? 'Yes' : 'No'}`,
      `- Left medial section (IVA/IVB) involvement: ${sections.leftMedial ? 'Yes' : 'No'}`,
      `- Right anterior section (V, VIII) involvement: ${sections.rightAnterior ? 'Yes' : 'No'}`,
      `- Right posterior section (VI, VII) involvement: ${sections.rightPosterior ? 'Yes' : 'No'}`,
      `- Caudate (I) involvement: ${sections.caudate ? 'Yes' : 'No'}`,
      ``,
      `GROUP: Pretext group: ${activeGroup}`,
      ``,
      `Hepatic Vein Anatomy: ${hepaticAnatomy}`,
      `Portal Vein Anatomy: ${portalAnatomy}`,
      ``,
      `ANNOTATION FACTORS:`,
      `V (hepatic veins / IVC): ${formatFactorValue('V')}`,
      `P (portal vein): ${formatFactorValue('P')}`,
      `E (extrahepatic extension): ${formatFactorValue('E')}`,
      `F (multifocality): ${formatFactorValue('F')}`,
      `R (rupture): ${formatFactorValue('R')}`,
      `C (caudate): ${formatFactorValue('C')}`,
      `N (node): ${formatFactorValue('N')}`,
      `M (metastases): ${formatFactorValue('M')}`,
    ].join('\n');
  }, [
    activeTiming,
    activeQuality,
    qualityNote,
    tumorDesc,
    sections,
    activeGroup,
    hepaticAnatomy,
    portalAnatomy,
    factorPolarity,
    factorSelection,
  ]);

  const toggleSegment = (key: keyof SectionMap) => {
    setSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'caudate') {
        setFactorPolarity((p) => ({ ...p, C: next.caudate ? 'Positive' : 'Negative' }));
      }
      return next;
    });
  };

  const chooseTiming = (choice: TimingChoice) => {
    setTiming(choice);
    setQuality(null);
    setStage('quality');
  };

  const chooseQuality = (choice: QualityChoice) => {
    setQuality(choice);
    setStage('tumor');
  };

  const setPolarityForFactor = (code: FactorCode, pol: Polarity) => {
    setFactorPolarity((prev) => ({ ...prev, [code]: pol }));
    if (code === 'C') {
      setSections((prev) => ({ ...prev, caudate: pol === 'Positive' }));
    }
  };

  const nextFactorBranch = () => {
    if (factorIdx < FACTORS.length - 1) {
      setFactorIdx((i) => i + 1);
    } else {
      setStage('report');
    }
  };

  const resetAll = () => {
    setTiming(null);
    setQuality(null);
    setQualityNote('');
    setTumorDesc('');
    setSections({
      leftLateral: false,
      leftMedial: false,
      rightAnterior: false,
      rightPosterior: false,
      caudate: false,
    });
    setHepaticAnatomy(HEPATIC_VEIN_VARIANTS[0]);
    setPortalAnatomy(PORTAL_VEIN_VARIANTS[0]);
    setFactorIdx(0);
    setFactorPolarity({
      V: 'Negative',
      P: 'Negative',
      E: 'Negative',
      F: 'Negative',
      R: 'Negative',
      C: 'Negative',
      N: 'Negative',
      M: 'Negative',
    });
    setStage('root');
  };

  const copyReport = async () => {
    await navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const exportJson = () => {
    const payload = {
      reportType: `STRUCTURED REPORT: ${activeTiming}`,
      timing: activeTiming,
      quality: { status: activeQuality, notes: qualityNote },
      tumorDescription: tumorDesc,
      liverSegments: {
        leftLateral_II_III: sections.leftLateral ? 'Yes' : 'No',
        leftMedial_IVA_IVB: sections.leftMedial ? 'Yes' : 'No',
        rightAnterior_V_VIII: sections.rightAnterior ? 'Yes' : 'No',
        rightPosterior_VI_VII: sections.rightPosterior ? 'Yes' : 'No',
        caudate_I: sections.caudate ? 'Yes' : 'No',
      },
      pretextGroup: activeGroup,
      vascularAnatomy: {
        hepaticVein: hepaticAnatomy,
        portalVein: portalAnatomy,
      },
      annotationFactors: {
        V: formatFactorValue('V'),
        P: formatFactorValue('P'),
        E: formatFactorValue('E'),
        F: formatFactorValue('F'),
        R: formatFactorValue('R'),
        C: formatFactorValue('C'),
        N: formatFactorValue('N'),
        M: formatFactorValue('M'),
      },
      formattedMacroText: reportText,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTiming.toLowerCase()}_structured_report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const branchIndent = (level: number): React.CSSProperties => ({
    marginLeft: `${level * 10}px`,
    paddingLeft: '10px',
    borderLeft: `2px solid ${UI.lineColor}`,
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  });

  const treeOptionBtn = (selected: boolean): React.CSSProperties => ({
    width: '100%',
    textAlign: 'left',
    padding: '7px 10px',
    borderRadius: '6px',
    border: `1px solid ${selected ? UI.borderSelected : UI.borderDefault}`,
    backgroundColor: selected ? UI.bgSelected : UI.bgNode,
    color: UI.textWhite,
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  });

  const nextStepBtn: React.CSSProperties = {
    alignSelf: 'flex-start',
    padding: '6px 12px',
    borderRadius: '6px',
    border: `1px solid ${UI.borderSelected}`,
    backgroundColor: UI.btnPrimary,
    color: UI.textWhite,
    fontSize: '11px',
    fontWeight: 700,
    cursor: 'pointer',
  };

  const backStepBtn: React.CSSProperties = {
    padding: '5px 10px',
    borderRadius: '6px',
    border: `1px solid ${UI.borderDefault}`,
    backgroundColor: UI.bgNode,
    color: UI.textWhite,
    fontSize: '11px',
    fontWeight: 600,
    cursor: 'pointer',
  };

  const fieldStyle: React.CSSProperties = {
    width: '100%',
    borderRadius: '6px',
    border: `1px solid ${UI.borderDefault}`,
    backgroundColor: UI.bgInput,
    color: UI.textWhite,
    padding: '7px 9px',
    fontSize: '12px',
    boxSizing: 'border-box',
  };

  const currentCode = FACTORS[factorIdx];
  const currentMeta = FACTOR_DETAILS[currentCode];
  const currentPol = factorPolarity[currentCode];

  return (
    <div
      style={{
        height: '100%',
        overflowY: 'auto',
        backgroundColor: UI.bgRoot,
        color: UI.textBright,
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontSize: '12px',
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${UI.borderDefault}`,
          paddingBottom: '8px',
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: UI.textAccent }}>
            PRETEXT DECISION TREE
          </div>
          <div style={{ fontSize: '11px', color: UI.textWhite }}>
            {timing ? `${timing} branch` : 'Pick a root option to branch'}
          </div>
        </div>
        <button type="button" onClick={resetAll} style={backStepBtn}>
          Reset
        </button>
      </div>

      {/* LEVEL 0: ROOT OPTIONS (PRETEXT vs POST-TEXT) */}
      <div
        style={{
          backgroundColor: UI.bgCard,
          border: `1px solid ${UI.borderDefault}`,
          borderRadius: '8px',
          padding: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <div style={{ fontWeight: 700, color: UI.textWhite }}>1. Choose Staging Type</div>
        <button
          type="button"
          onClick={() => chooseTiming('PRETEXT')}
          style={treeOptionBtn(timing === 'PRETEXT')}
        >
          <span style={{ color: UI.textWhite }}>PRETEXT</span>
          <span style={{ color: UI.textAccent, fontSize: '11px' }}>
            {timing === 'PRETEXT' ? '▾ active' : '▸ select'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => chooseTiming('POST-TEXT')}
          style={treeOptionBtn(timing === 'POST-TEXT')}
        >
          <span style={{ color: UI.textWhite }}>POST-TEXT</span>
          <span style={{ color: UI.textAccent, fontSize: '11px' }}>
            {timing === 'POST-TEXT' ? '▾ active' : '▸ select'}
          </span>
        </button>
      </div>

      {/* LEVEL 1: QUALITY OPTIONS SPECIFIC TO CHOSEN TIMING */}
      {timing && (
        <div style={branchIndent(1)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>
              2. {timing} Scan Quality
            </div>
            {(['Satisfactory', 'Suboptimal', 'Nondiagnostic', 'Other'] as QualityChoice[]).map(
              (q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => chooseQuality(q)}
                  style={treeOptionBtn(quality === q)}
                >
                  <span style={{ color: UI.textWhite }}>{q}</span>
                  <span style={{ color: UI.textAccent, fontSize: '11px' }}>
                    {quality === q ? '▾ active' : '▸ branch'}
                  </span>
                </button>
              )
            )}
            {quality === 'Other' && (
              <input
                type="text"
                placeholder="Specify quality detail..."
                value={qualityNote}
                onChange={(e) => setQualityNote(e.target.value)}
                style={fieldStyle}
              />
            )}
          </div>
        </div>
      )}

      {/* LEVEL 2: TUMOR DESCRIPTION & SIZE */}
      {quality && stage !== 'root' && stage !== 'quality' && (
        <div style={branchIndent(2)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>
              3. Tumor Description & Size ({activeQuality})
            </div>
            <textarea
              rows={2}
              placeholder="Enter tumor description and dimensions..."
              value={tumorDesc}
              onChange={(e) => setTumorDesc(e.target.value)}
              style={fieldStyle}
            />
            {stage === 'tumor' && (
              <button
                type="button"
                onClick={() => setStage('segments')}
                style={nextStepBtn}
              >
                Next: Liver Sections ▸
              </button>
            )}
          </div>
        </div>
      )}

      {/* LEVEL 3: LIVER SECTIONS & PRETEXT GROUP */}
      {(stage === 'segments' ||
        stage === 'vasculature' ||
        stage === 'annotations' ||
        stage === 'report') && (
        <div style={branchIndent(3)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>
              4. Liver Sections → Group {activeGroup.split(' ')[0]}
            </div>
            {(
              [
                ['leftLateral', 'Left lateral section (II/III)'],
                ['leftMedial', 'Left medial section (IVA/IVB)'],
                ['rightAnterior', 'Right anterior section (V, VIII)'],
                ['rightPosterior', 'Right posterior section (VI, VII)'],
                ['caudate', 'Caudate (I)'],
              ] as [keyof SectionMap, string][]
            ).map(([key, label]) => {
              const isYes = sections[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleSegment(key)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: `1px solid ${isYes ? UI.warnBorder : UI.borderDefault}`,
                    backgroundColor: isYes ? UI.warnBg : UI.bgNode,
                    color: UI.textWhite,
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ color: UI.textWhite }}>{label}</span>
                  <span style={{ color: UI.textWhite, fontWeight: 700 }}>
                    {isYes ? 'Yes' : 'No'}
                  </span>
                </button>
              );
            })}

            <select
              value={activeGroup}
              onChange={(e) => setGroupOverride(e.target.value)}
              style={fieldStyle}
            >
              {GROUP_CHOICES.map((grp) => (
                <option
                  key={grp}
                  value={grp}
                  style={{ backgroundColor: UI.bgInput, color: UI.textWhite }}
                >
                  {grp}
                </option>
              ))}
            </select>

            {stage === 'segments' && (
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setStage('tumor')}
                  style={backStepBtn}
                >
                  ◂ Back
                </button>
                <button
                  type="button"
                  onClick={() => setStage('vasculature')}
                  style={nextStepBtn}
                >
                  Next: Vessel Anatomy ▸
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LEVEL 4: VASCULAR ANATOMY */}
      {(stage === 'vasculature' || stage === 'annotations' || stage === 'report') && (
        <div style={branchIndent(4)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>5. Vascular Anatomy</div>
            <div style={{ color: UI.textAccent, fontSize: '11px', fontWeight: 600 }}>
              Hepatic Vein Anatomy
            </div>
            <select
              value={hepaticAnatomy}
              onChange={(e) => setHepaticAnatomy(e.target.value)}
              style={fieldStyle}
            >
              {HEPATIC_VEIN_VARIANTS.map((opt) => (
                <option
                  key={opt}
                  value={opt}
                  style={{ backgroundColor: UI.bgInput, color: UI.textWhite }}
                >
                  {opt}
                </option>
              ))}
            </select>

            <div style={{ color: UI.textAccent, fontSize: '11px', fontWeight: 600 }}>
              Portal Vein Anatomy
            </div>
            <select
              value={portalAnatomy}
              onChange={(e) => setPortalAnatomy(e.target.value)}
              style={fieldStyle}
            >
              {PORTAL_VEIN_VARIANTS.map((opt) => (
                <option
                  key={opt}
                  value={opt}
                  style={{ backgroundColor: UI.bgInput, color: UI.textWhite }}
                >
                  {opt}
                </option>
              ))}
            </select>

            {stage === 'vasculature' && (
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setStage('segments')}
                  style={backStepBtn}
                >
                  ◂ Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFactorIdx(0);
                    setStage('annotations');
                  }}
                  style={nextStepBtn}
                >
                  Next: VPEFRCNM ({FACTORS[0]}) ▸
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LEVEL 5: STEP-BY-STEP FACTOR DRILL-DOWN */}
      {(stage === 'annotations' || stage === 'report') && (
        <div style={branchIndent(5)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>
              6. {currentMeta.title} ({factorIdx + 1}/{FACTORS.length})
            </div>
            <div style={{ color: UI.textBright, fontSize: '11px' }}>{currentMeta.subtitle}</div>

            <button
              type="button"
              onClick={() => setPolarityForFactor(currentCode, 'Negative')}
              style={{
                ...treeOptionBtn(currentPol === 'Negative'),
                backgroundColor: currentPol === 'Negative' ? UI.negBg : UI.bgNode,
                borderColor: currentPol === 'Negative' ? UI.negBorder : UI.borderDefault,
              }}
            >
              <span style={{ color: UI.textWhite }}>Negative</span>
              <span style={{ color: UI.textWhite, fontSize: '11px' }}>
                {currentPol === 'Negative' ? '● selected' : '○'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPolarityForFactor(currentCode, 'Positive')}
              style={{
                ...treeOptionBtn(currentPol === 'Positive'),
                backgroundColor: currentPol === 'Positive' ? UI.posBg : UI.bgNode,
                borderColor: currentPol === 'Positive' ? UI.posBorder : UI.borderDefault,
              }}
            >
              <span style={{ color: UI.textWhite }}>Positive</span>
              <span style={{ color: UI.textWhite, fontSize: '11px' }}>
                {currentPol === 'Positive' ? '▾ criteria' : '▸ criteria'}
              </span>
            </button>

            {currentPol === 'Positive' && currentMeta.options && (
              <div style={branchIndent(1)}>
                {currentMeta.options.map((opt) => {
                  const picked = factorSelection[currentCode] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setFactorSelection((prev) => ({ ...prev, [currentCode]: opt }))
                      }
                      style={{
                        ...treeOptionBtn(picked),
                        fontSize: '11px',
                        padding: '6px 8px',
                      }}
                    >
                      <span style={{ color: UI.textWhite }}>{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {stage === 'annotations' && (
              <div style={{ display: 'flex', gap: '6px', paddingTop: '2px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (factorIdx > 0) setFactorIdx((i) => i - 1);
                    else setStage('vasculature');
                  }}
                  style={backStepBtn}
                >
                  ◂ Back
                </button>
                <button type="button" onClick={nextFactorBranch} style={nextStepBtn}>
                  {factorIdx < FACTORS.length - 1
                    ? `Next: ${FACTORS[factorIdx + 1]} ▸`
                    : 'Show Report ▸'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LEVEL 6: FINAL REPORT BRANCH */}
      {stage === 'report' && (
        <div style={branchIndent(6)}>
          <div
            style={{
              backgroundColor: UI.bgCard,
              border: `1px solid ${UI.borderDefault}`,
              borderRadius: '8px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, color: UI.textWhite }}>7. Structured Report</div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" onClick={copyReport} style={nextStepBtn}>
                {copied ? 'Copied' : 'Copy Text'}
              </button>
              <button type="button" onClick={exportJson} style={backStepBtn}>
                Export JSON
              </button>
            </div>
            <pre
              style={{
                borderRadius: '6px',
                border: `1px solid ${UI.borderDefault}`,
                backgroundColor: UI.bgInput,
                color: UI.textWhite,
                padding: '8px',
                fontSize: '11px',
                lineHeight: 1.45,
                whiteSpace: 'pre-wrap',
                fontFamily: 'monospace',
                maxHeight: '240px',
                overflowY: 'auto',
                margin: 0,
              }}
            >
              {reportText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

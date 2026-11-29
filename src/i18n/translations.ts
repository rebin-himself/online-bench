import type { ExampleId } from '../engine/examples';

export type Locale = 'en' | 'ckb';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  truthTable: string;
  categories: {
    power: string;
    switches: string;
    gates: string;
    indicators: string;
  };
  components: {
    VCC: string;
    GND: string;
    SPDT: string;
    LED: string;
    AND: string;
    OR: string;
    NAND: string;
    NOR: string;
    XOR: string;
    XNOR: string;
    NOT: string;
    BUF: string;
  };
  actions: {
    live: string;
    undo: string;
    redo: string;
    delete: string;
    rotate: string;
    fitView: string;
    zoomIn: string;
    zoomOut: string;
    toggle: string;
    cancel: string;
    close: string;
    examples: string;
    load: string;
    clear: string;
    clearAll: string;
    lightMode: string;
    darkMode: string;
    languageToggle: string;
    copyMarkdown: string;
    copyCsv: string;
    copied: string;
    exportPng: string;
    imageSaved: string;
    prevPage: string;
    nextPage: string;
    autoRoute: string;
    properties: string;
  };
  inspector: {
    label: string;
    hotkey: string;
    hotkeyPlaceholder: string;
    state: string;
    wire: string;
    junction: string;
    wireDragHint: string;
    signal: string;
  };
  signals: {
    '1': string;
    '0': string;
    X: string;
    E: string;
    OSC: string;
  };
  legend: {
    high: string;
    low: string;
    floating: string;
  };
  diagnostics: {
    title: string;
    FLOATING_PIN: string;
    SHORT_CIRCUIT: string;
    FEEDBACK_LOOP: string;
    highlightHint: string;
  };
  truthTablePanel: {
    inputsLabel: string;
    outputsLabel: string;
    rowClickHint: string;
    emptyTitle: string;
    emptySubtitle: string;
    noOutputsWarning: string;
    pageLabel: string;
    rowsLabel: string;
    pageSummary: string;
  };
  examplesModal: {
    title: string;
    subtitle: string;
    items: Record<ExampleId, { title: string; description: string }>;
  };
  clearDialog: {
    title: string;
    body: string;
  };
  quickStartSteps: string;
  quickStartExamplesCta: string;
  wiringHint: string;
  savedIndicator: string;
  guardrailPaginated: string;
  emptyCanvasHint: string;
  ltrViewportBadge: string;
  componentsCount: string;
  algebra: {
    shortTitle: string;
    title: string;
    formula: string;
    buildHeading: string;
    liveHeading: string;
    syntaxHint: string;
    previewLabel: string;
    presetsLabel: string;
    buildCircuit: string;
    emptyCircuitHint: string;
    drawnEquation: string;
    simplified: string;
    copy: string;
    edit: string;
    useSimplified: string;
    invalidReasons: {
      FLOATING: string;
      SHORT_CIRCUIT: string;
      CYCLE: string;
      UNSUPPORTED: string;
    };
    parseErrors: {
      EMPTY: string;
      UNEXPECTED_TOKEN: string;
      MISSING_CLOSE_PAREN: string;
      EXPECTED_OPERAND: string;
      INVALID_OUTPUT_NAME: string;
      TOO_MANY_VARS: string;
      TOO_MANY_OPS: string;
      TOO_MANY_GATES: string;
    };
  };
  tools: {
    workbench: string;
    kmap: string;
  };
  kmap: {
    title: string;
    subtitle: string;
    varsOption: string;
    sopLabel: string;
    posLabel: string;
    importFromCircuit: string;
    selectLedPrompt: string;
    clear: string;
    examples: string;
    presetHomework: string;
    preset3VarClass: string;
    presetFourCorner: string;
    presetDontCare: string;
    tapCellHint: string;
    truthTableHeading: string;
    tapRowToToggle: string;
    onesLabel: string;
    zerosLabel: string;
    tabFormula: string;
    tabIndices: string;
    solve: string;
    apply: string;
    mintermsInputLabel: string;
    maxtermsInputLabel: string;
    dontCareInputLabel: string;
    optionalPlaceholder: string;
    buildInWorkbench: string;
    copyFormula: string;
    stepsHeading: string;
    step1Title: string;
    step2Title: string;
    step3Title: string;
    step4Title: string;
    groupingOnes: string;
    groupingZeros: string;
    termMappingHeading: string;
    grayCodeNote: string;
    countsSummary: string;
    groupLabel: string;
    cellsCount: string;
    wrapAroundBadge: string;
    usesDontCareBadge: string;
    coveredCellsLabel: string;
    eliminatedVarsLabel: string;
    keptVarsLabel: string;
    noneLabel: string;
    posRuleNote: string;
    resultTermLabel: string;
    spotlightHint: string;
    constantAllZeroSop: string;
    constantAllOnePos: string;
    constantFullMap: string;
    errors: {
      KMAP_VAR_COUNT_UNSUPPORTED: string;
      invalidIndex: string;
      importUnsupportedVars: string;
      importNoOutputs: string;
      importInvalidSignal: string;
      buildFailed: string;
    };
  };
}

export const translations: Record<Locale, Translations> = {
  en: {
    appTitle: 'Digital Workbench',
    appSubtitle: 'Digital Logic',
    truthTable: 'Truth Table',
    categories: {
      power: 'Power & Ground',
      switches: 'Switches',
      gates: 'Logic Gates',
      indicators: 'Indicators',
    },
    components: {
      VCC: 'Battery (VCC)',
      GND: 'Ground (GND)',
      SPDT: 'SPDT Switch',
      LED: 'Indicator Light',
      AND: 'AND',
      OR: 'OR',
      NAND: 'NAND',
      NOR: 'NOR',
      XOR: 'XOR',
      XNOR: 'XNOR',
      NOT: 'NOT',
      BUF: 'BUF',
    },
    actions: {
      live: 'Live',
      undo: 'Undo',
      redo: 'Redo',
      delete: 'Delete',
      rotate: 'Rotate',
      fitView: 'Fit View',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      toggle: 'Toggle',
      cancel: 'Cancel',
      close: 'Close',
      examples: 'Examples',
      load: 'Load',
      clear: 'Clear',
      clearAll: 'Clear All',
      lightMode: 'Light Mode',
      darkMode: 'Dark Mode',
      languageToggle: 'کوردی',
      copyMarkdown: 'Copy Markdown',
      copyCsv: 'Copy CSV',
      copied: 'Copied!',
      exportPng: 'Export PNG',
      imageSaved: 'Saved PNG',
      prevPage: 'Prev',
      nextPage: 'Next',
      autoRoute: 'Auto-Route',
      properties: 'Properties',
    },
    inspector: {
      label: 'Label',
      hotkey: 'Hotkey',
      hotkeyPlaceholder: 'A, B, Space',
      state: 'State',
      wire: 'Wire',
      junction: 'Junction',
      wireDragHint: 'Drag segments to reshape',
      signal: 'Signal',
    },
    signals: {
      '1': 'HIGH (1)',
      '0': 'LOW (0)',
      X: 'Floating (X)',
      E: 'Short (E)',
      OSC: 'Loop (OSC)',
    },
    legend: {
      high: 'HIGH (1)',
      low: 'LOW (0)',
      floating: 'Floating (X)',
    },
    diagnostics: {
      title: 'Circuit Diagnostics',
      FLOATING_PIN: 'Floating pin detected (unconnected input).',
      SHORT_CIRCUIT: 'Short circuit detected (conflicting signal drivers).',
      FEEDBACK_LOOP: 'Unstable feedback loop detected.',
      highlightHint: 'Hover or tap an issue to highlight on canvas',
    },
    truthTablePanel: {
      inputsLabel: 'Inputs',
      outputsLabel: 'Outputs',
      rowClickHint: 'Tap any row to test those switch states live',
      emptyTitle: 'No switches or lights yet',
      emptySubtitle:
        'Add at least one SPDT switch and an Indicator Light (LED) to generate a truth table.',
      noOutputsWarning:
        'No Indicator Light (LED) found. Add an LED to observe output columns.',
      pageLabel: 'Page',
      rowsLabel: 'rows',
      pageSummary: 'Page {page} of {totalPages} ({shown} / {total} rows)',
    },
    examplesModal: {
      title: 'Example Lab Circuits',
      subtitle: 'Load a verified lab circuit in 1 tap (Undo-safe)',
      items: {
        'and-ewb': {
          title: 'Classic 2-Input AND',
          description:
            'Battery (VCC) & Ground (GND) wired to two SPDT switches, an AND gate, and an Indicator Light.',
        },
        'xor-from-nand': {
          title: 'XOR from 4 NAND Gates',
          description:
            'Universal NAND implementation of XOR — open the Truth Table to verify 0, 1, 1, 0.',
        },
        'half-adder': {
          title: 'Half Adder (Sum & Carry)',
          description:
            'Binary addition using XOR (SUM) and AND (CARRY) with dual indicator lights.',
        },
      },
    },
    clearDialog: {
      title: 'Clear Canvas?',
      body: 'Remove all components and wires from the canvas? You can still undo this action.',
    },
    quickStartSteps:
      '1. Place components  •  2. Tap pins to wire  •  3. Open Truth Table',
    quickStartExamplesCta: 'Or load a ready-made lab circuit:',
    wiringHint:
      'Tap a pin, junction, or wire to connect • Tap empty space to cancel',
    savedIndicator: 'Saved',
    guardrailPaginated:
      'More than 6 switches detected. Showing paginated results.',
    emptyCanvasHint: 'Tap a component to place it on the canvas',
    ltrViewportBadge: 'LTR Schematic',
    componentsCount: 'parts',
    algebra: {
      shortTitle: 'Algebra',
      title: 'Boolean Algebra',
      formula: 'Formula',
      buildHeading: 'Build from Formula',
      liveHeading: 'Live Circuit Equations',
      syntaxHint: "Use + for OR, * for AND, ' for NOT, or NAND / NOR / XOR",
      previewLabel: 'Preview',
      presetsLabel: 'Quick examples',
      buildCircuit: 'Build Circuit',
      emptyCircuitHint:
        'Add an LED output to see its live Boolean equation, or type a formula above to build a circuit.',
      drawnEquation: 'Circuit',
      simplified: 'Simplified',
      copy: 'Copy',
      edit: 'Edit',
      useSimplified: 'Use Simplified',
      invalidReasons: {
        FLOATING: 'Floating input',
        SHORT_CIRCUIT: 'Short circuit',
        CYCLE: 'Feedback loop',
        UNSUPPORTED: 'Unsupported element',
      },
      parseErrors: {
        EMPTY: 'Enter a Boolean formula first.',
        UNEXPECTED_TOKEN: 'Unexpected symbol "{token}" in formula.',
        MISSING_CLOSE_PAREN: 'Missing closing parenthesis.',
        EXPECTED_OPERAND: 'Expected a variable or expression after operator.',
        INVALID_OUTPUT_NAME: 'Invalid output name "{token}" before "=".',
        TOO_MANY_VARS: 'Too many input variables (maximum {limit}).',
        TOO_MANY_OPS: 'Expression is too long (maximum {limit} operations).',
        TOO_MANY_GATES: 'Circuit exceeds maximum size ({limit} gates).',
      },
    },
    tools: {
      workbench: 'Workbench',
      kmap: 'K-Map',
    },
    kmap: {
      title: 'Karnaugh Map Studio',
      subtitle: '2–4 variable SOP & POS minimizer with wrap-around loops',
      varsOption: '{n} Vars',
      sopLabel: 'SOP (1s)',
      posLabel: 'POS (0s)',
      importFromCircuit: 'Import from Circuit',
      selectLedPrompt: 'Output LED:',
      clear: 'Clear',
      examples: 'Examples',
      presetHomework: '4-Var Homework',
      preset3VarClass: '3-Var Classroom',
      presetFourCorner: '4-Corner Wrap',
      presetDontCare: "3-Var Don't-Care (X)",
      tapCellHint: 'Tap any cell to cycle: 0 → 1 → X',
      truthTableHeading: 'Classroom Truth Table',
      tapRowToToggle: 'Tap any row to toggle F: 0 → 1 → X',
      onesLabel: '1s',
      zerosLabel: '0s',
      tabFormula: 'From Equation',
      tabIndices: 'From Minterms / Maxterms',
      solve: 'Solve',
      apply: 'Apply',
      mintermsInputLabel: 'Minterms (1s)',
      maxtermsInputLabel: 'Maxterms (0s)',
      dontCareInputLabel: "Don't-Cares (X)",
      optionalPlaceholder: 'optional, e.g. 0, 1',
      buildInWorkbench: 'Build in Workbench',
      copyFormula: 'Copy Formula',
      stepsHeading: 'Step-by-Step Textbook Solution',
      step1Title: '1. Inputs & Target Cells',
      step2Title: '2. Gray-Code K-Map Placement',
      step3Title: '3. Group Formation (Loop by Loop)',
      step4Title: '4. Final Minimized Expression',
      groupingOnes: 'Grouping 1s (Sum of Products — SOP)',
      groupingZeros: 'Grouping 0s (Product of Sums — POS)',
      termMappingHeading: 'Term → Cell Mapping',
      grayCodeNote:
        'Adjacent rows/columns follow Gray code (00, 01, 11, 10) so only 1 bit changes per step—including opposite edges and all 4 corners.',
      countsSummary: '{ones} ones · {zeros} zeros · {dontCares} X',
      groupLabel: 'Group {n}',
      cellsCount: '{count} cells',
      wrapAroundBadge: 'Wrap-around',
      usesDontCareBadge: 'Uses X',
      coveredCellsLabel: 'Covered cells:',
      eliminatedVarsLabel: 'Eliminated (changing):',
      keptVarsLabel: 'Constant (kept):',
      noneLabel: 'None',
      posRuleNote: 'POS flipped rule: constant 0 = unbarred, constant 1 = barred',
      resultTermLabel: 'Term:',
      spotlightHint:
        'Tap or hover a group card to spotlight its loop on the grid',
      constantAllZeroSop: 'No 1s on the map — output is constantly 0.',
      constantAllOnePos: 'No 0s on the map — output is constantly 1.',
      constantFullMap:
        'All cells combine into a single full-map group — output is constantly {value}.',
      errors: {
        KMAP_VAR_COUNT_UNSUPPORTED:
          'K-Map supports 2 to 4 input variables (found {count}).',
        invalidIndex: 'Invalid cell index "{token}" (valid range: 0–{max}).',
        importUnsupportedVars:
          'Workbench circuit needs 2 to 4 SPDT switches to import into K-Map.',
        importNoOutputs:
          'Add at least one LED output in Workbench before importing.',
        importInvalidSignal:
          'Selected LED has floating (X), shorted (E), or oscillating signals.',
        buildFailed: 'Could not build a circuit from this expression.',
      },
    },
  },
  ckb: {
    appTitle: 'وۆرکبێنچی دیجیتاڵ',
    appSubtitle: 'لۆجیکی دیجیتاڵ',
    truthTable: 'خشتەی ڕاستی',
    categories: {
      power: 'وزە و زەوی',
      switches: 'سویچەکان',
      gates: 'گەیتە لۆجیکییەکان',
      indicators: 'نیشاندەرەکان',
    },
    components: {
      VCC: 'پاتری (VCC)',
      GND: 'زەوی (GND)',
      SPDT: 'سویچی SPDT',
      LED: 'گڵۆپی نیشاندەر',
      AND: 'AND',
      OR: 'OR',
      NAND: 'NAND',
      NOR: 'NOR',
      XOR: 'XOR',
      XNOR: 'XNOR',
      NOT: 'NOT',
      BUF: 'BUF',
    },
    actions: {
      live: 'ڕاستەوخۆ',
      undo: 'پاشگەزبوونەوە',
      redo: 'دووبارەکردنەوە',
      delete: 'سڕینەوە',
      rotate: 'خولاندنەوە',
      fitView: 'گونجاندنی دیمەن',
      zoomIn: 'گەورەکردن',
      zoomOut: 'بچووککردنەوە',
      toggle: 'گۆڕینی دۆخ',
      cancel: 'هەڵوەشاندنەوە',
      close: 'داخستن',
      examples: 'نموونەکان',
      load: 'کردنەوە',
      clear: 'سڕینەوەی تەختە',
      clearAll: 'سڕینەوەی هەمووی',
      lightMode: 'دۆخی ڕووناک',
      darkMode: 'دۆخی تاریک',
      languageToggle: 'EN',
      copyMarkdown: 'کۆپی وەک Markdown',
      copyCsv: 'کۆپی وەک CSV',
      copied: 'کۆپیکرا!',
      exportPng: 'وێنەی PNG',
      imageSaved: 'وێنە پاشەکەوت کرا',
      prevPage: 'پێشوو',
      nextPage: 'دواتر',
      autoRoute: 'ڕێڕەوی خۆکار',
      properties: 'تایبەتمەندییەکان',
    },
    inspector: {
      label: 'ناو',
      hotkey: 'دوگمەی کلیل',
      hotkeyPlaceholder: 'A, B, Space',
      state: 'دۆخ',
      wire: 'وایەر',
      junction: 'خاڵی بەستنەوە',
      wireDragHint: 'بەشەکانی وایەر ڕابکێشە بۆ گۆڕینی شێوە',
      signal: 'سیگناڵ',
    },
    signals: {
      '1': 'بەرز (1)',
      '0': 'نزم (0)',
      X: 'هەڵواسراو (X)',
      E: 'شۆرت (E)',
      OSC: 'سووڕی ناجێگیر (OSC)',
    },
    legend: {
      high: 'بەرز (1)',
      low: 'نزم (0)',
      floating: 'هەڵواسراو (X)',
    },
    diagnostics: {
      title: 'پشکنینی بازنە',
      FLOATING_PIN: 'پینی هەڵواسراو دۆزرایەوە (تێچووی نەبەستراو).',
      SHORT_CIRCUIT: 'شۆرتی کارەبایی دۆزرایەوە (پێکدادانی سیگناڵەکان).',
      FEEDBACK_LOOP: 'بازنەی گەڕانەوەی ناجێگیر دۆزرایەوە.',
      highlightHint:
        'ماوس بخەرە سەر یان کلیک لە هەڵە بکە بۆ دیاریکردنی لەسەر تەختەکە',
    },
    truthTablePanel: {
      inputsLabel: 'تێچووەکان',
      outputsLabel: 'دەرچووەکان',
      rowClickHint:
        'کلیک لە هەر ڕیزێک بکە بۆ تاقیکردنەوەی دۆخی سویچەکان ڕاستەوخۆ',
      emptyTitle: 'هێشتا هیچ سویچ یان گڵۆپێک نییە',
      emptySubtitle:
        'لانیکەم یەک سویچی SPDT و گڵۆپێکی نیشاندەر (LED) زیاد بکە بۆ دروستکردنی خشتەی ڕاستی.',
      noOutputsWarning:
        'هیچ گڵۆپێکی نیشاندەر (LED) نییە. گڵۆپێک زیاد بکە بۆ بینینی دەرچووەکان.',
      pageLabel: 'پەڕە',
      rowsLabel: 'ڕیز',
      pageSummary: 'پەڕەی {page} لە {totalPages} ({shown} / {total} ڕیز)',
    },
    examplesModal: {
      title: 'بازنە نموونەییەکانی تاقیگە',
      subtitle: 'بازنەیەکی پەسەندکراوی تاقیگە بە یەک کلیک بکەرەوە',
      items: {
        'and-ewb': {
          title: 'گەیتی AND دوو تێچوو',
          description:
            'پاتری (VCC) و زەوی (GND) بەستراون بە دوو سویچی SPDT و گەیتی AND و گڵۆپی نیشاندەر.',
        },
        'xor-from-nand': {
          title: 'دروستکردنی XOR بە ٤ گەیتی NAND',
          description:
            'جێبەجێکردنی گەیتی XOR بە چوار گەیتی NAND — خشتەی ڕاستی بکەرەوە بۆ بینینی 0, 1, 1, 0.',
        },
        'half-adder': {
          title: 'نیوە-کۆکەرەوە (Sum و Carry)',
          description:
            'کۆکردنەوەی دوو بتی دووانی بە گەیتی XOR (SUM) و AND (CARRY) لەگەڵ دوو گڵۆپی نیشاندەر.',
        },
      },
    },
    clearDialog: {
      title: 'سڕینەوەی تەختەکە؟',
      body: 'هەموو پارچەکان و وایەرەکان بسڕێنەوە؟ هێشتا دەتوانیت بە پاشگەزبوونەوە بیانگەڕێنیتەوە.',
    },
    quickStartSteps:
      '١. پارچەکان دابنێ  •  ٢. کلیک لە پینەکان بکە بۆ وایەر  •  ٣. خشتەی ڕاستی بکەرەوە',
    quickStartExamplesCta: 'یان بازنەیەکی ئامادەکراوی تاقیگە بکەرەوە:',
    wiringHint:
      'کلیک لە پین، خاڵ، یان وایەرێک بکە بۆ بەستنەوە • کلیک لە بۆشایی بکە بۆ پاشگەزبوونەوە',
    savedIndicator: 'پاشەکەوتکرا',
    guardrailPaginated:
      'زیاتر لە ٦ سویچ دۆزرایەوە. ئەنجامەکان بە پەڕە پیشان دەدرێن.',
    emptyCanvasHint: 'کلیک لە هەر پارچەیەک بکە بۆ دانانی لەسەر تەختەکە',
    ltrViewportBadge: 'بازنەی LTR',
    componentsCount: 'پارچە',
    algebra: {
      shortTitle: 'جەبر',
      title: 'جەبری بوولی',
      formula: 'هاوکێشە',
      buildHeading: 'دروستکردن لە هاوکێشەوە',
      liveHeading: 'هاوکێشەکانی بازنەکە',
      syntaxHint: "نیشانەی + بۆ OR، * بۆ AND، ' بۆ NOT، یان NAND / NOR / XOR بەکاربهێنە",
      previewLabel: 'پێشبینین',
      presetsLabel: 'نموونە خێراکان',
      buildCircuit: 'دروستکردنی بازنە',
      emptyCircuitHint:
        'گڵۆپێکی نیشاندەر (LED) زیاد بکە بۆ بینینی هاوکێشە بوولییەکەی، یان لە سەرەوە هاوکێشەیەک بنووسە بۆ دروستکردنی بازنە.',
      drawnEquation: 'بازنە',
      simplified: 'سادەکراو',
      copy: 'کۆپی',
      edit: 'دەستکاری',
      useSimplified: 'بەکارهێنانی سادەکراو',
      invalidReasons: {
        FLOATING: 'تێچووی هەڵواسراو',
        SHORT_CIRCUIT: 'شۆرتی کارەبایی',
        CYCLE: 'سووڕی گەڕانەوە',
        UNSUPPORTED: 'پارچەی نەناسراو',
      },
      parseErrors: {
        EMPTY: 'سەرەتا هاوکێشەیەکی بوولی بنووسە.',
        UNEXPECTED_TOKEN: 'نیشانەی نەگونجاو "{token}" لە هاوکێشەکەدا.',
        MISSING_CLOSE_PAREN: 'کەوانەی داخستن لەبیرکراوە.',
        EXPECTED_OPERAND: 'پێویستە گۆڕاو یان دەربڕینێک لە دوای کردارەکە هەبێت.',
        INVALID_OUTPUT_NAME: 'ناوی دەرچووی نەگونجاو "{token}" پێش "=".',
        TOO_MANY_VARS: 'ژمارەی گۆڕاوەکان زۆرە (زیاترین {limit}).',
        TOO_MANY_OPS: 'هاوکێشەکە زۆر درێژە (زیاترین {limit} کردار).',
        TOO_MANY_GATES: 'بازنەکە لە سنووری گەیتەکان تێدەپەڕێت ({limit} گەیت).',
      },
    },
    tools: {
      workbench: 'تاقیگە',
      kmap: 'نەخشەی کارنۆ',
    },
    kmap: {
      title: 'ستۆدیۆی نەخشەی کارنۆ',
      subtitle: 'سادەکەرەوەی ٢–٤ گۆڕاو بۆ SOP و POS لەگەڵ ئەڵقەی لێوارەکان',
      varsOption: '{n} گۆڕاو',
      sopLabel: 'SOP (١کان)',
      posLabel: 'POS (٠کان)',
      importFromCircuit: 'هێنان لە بازنەوە',
      selectLedPrompt: 'گڵۆپی دەرچوو:',
      clear: 'سڕینەوە',
      examples: 'نموونەکان',
      presetHomework: 'ئەرکی ٤ گۆڕاو',
      preset3VarClass: 'نموونەی پۆلی ٣ گۆڕاو',
      presetFourCorner: '٤ گۆشە پێکەوە',
      presetDontCare: '٣ گۆڕاو بێ-باک (X)',
      tapCellHint: 'کلیک لە هەر خانەیەک بکە بۆ گۆڕین: 0 → 1 → X',
      truthTableHeading: 'خشتەی ڕاستی پۆل',
      tapRowToToggle: 'کلیک لە هەر ڕیزێک بکە بۆ گۆڕینی F: 0 → 1 → X',
      onesLabel: '١کان',
      zerosLabel: '٠کان',
      tabFormula: 'لە هاوکێشەوە',
      tabIndices: 'لە مینتێرم / ماکستێرمەوە',
      solve: 'شیکارکردن',
      apply: 'جێبەجێکردن',
      mintermsInputLabel: 'مینتێرمەکان (١کان)',
      maxtermsInputLabel: 'ماکستێرمەکان (٠کان)',
      dontCareInputLabel: 'بێ-باکەکان (X)',
      optionalPlaceholder: 'بژاردەیی، نموونە: 0, 1',
      buildInWorkbench: 'دروستکردن لە تاقیگە',
      copyFormula: 'کۆپیکردنی هاوکێشە',
      stepsHeading: 'شیکارکردنی هەنگاو بە هەنگاو',
      step1Title: '١. تێچووەکان و خانە ئامانجەکان',
      step2Title: '٢. دانان لەسەر خشتەی کۆدی گڕەی',
      step3Title: '٣. پێکهێنانی ئەڵقەکان',
      step4Title: '٤. هاوکێشەی کۆتایی سادەکراو',
      groupingOnes: 'ئەڵقەکردنی ١کان (SOP)',
      groupingZeros: 'ئەڵقەکردنی ٠کان (POS)',
      termMappingHeading: 'گەیاندنی بڕگە → خانە',
      grayCodeNote:
        'ستوون و ڕیزە تەنیشت یەکەکان کۆدی گڕەی (00, 01, 11, 10) پەیڕەو دەکەن تا لە هەر هەنگاوێکدا تەنها ١ بت بگۆڕێت، بە لێوارە بەرامبەرەکان و ٤ گۆشەکەشەوە.',
      countsSummary: '{ones} یەک · {zeros} سفر · {dontCares} X',
      groupLabel: 'ئەڵقەی {n}',
      cellsCount: '{count} خانە',
      wrapAroundBadge: 'لێوار پێچراو',
      usesDontCareBadge: 'X بەکاردێنێت',
      coveredCellsLabel: 'خانە داپۆشراوەکان:',
      eliminatedVarsLabel: 'سڕدراوەکان (گۆڕاو):',
      keptVarsLabel: 'جێگیرەکان (ماوە):',
      noneLabel: 'هیچ',
      posRuleNote: 'یاسای POS: نەگۆڕی 0 = بێ هێڵ، نەگۆڕی 1 = بە هێڵ',
      resultTermLabel: 'بڕگە:',
      spotlightHint:
        'کلیک یان ماوس بخەرە سەر هەر ئەڵقەیەک بۆ دیاریکردنی لەسەر نەخشەکە',
      constantAllZeroSop: 'هیچ ١ێک لەسەر نەخشەکە نییە — دەرچوو هەمیشە 0 دەبێت.',
      constantAllOnePos: 'هیچ ٠ێک لەسەر نەخشەکە نییە — دەرچوو هەمیشە 1 دەبێت.',
      constantFullMap:
        'هەموو خانەکان پێکەوە یەک ئەڵقەی تەواو دروست دەکەن — دەرچوو هەمیشە {value} دەبێت.',
      errors: {
        KMAP_VAR_COUNT_UNSUPPORTED:
          'نەخشەی کارنۆ تەنها پشتگیری ٢ بۆ ٤ گۆڕاو دەکات ({count} دۆزرایەوە).',
        invalidIndex: 'ژمارەی خانەی هەڵە "{token}" (ماوەی دروست: 0–{max}).',
        importUnsupportedVars:
          'بازنەی تاقیگە پێویستی بە ٢ بۆ ٤ سویچی SPDT هەیە بۆ هێنانە ناو نەخشەی کارنۆ.',
        importNoOutputs:
          'لانیکەم یەک گڵۆپی LED لە تاقیگە زیاد بکە پێش هێنان.',
        importInvalidSignal:
          'گڵۆپە هەڵبژێردراوەکە سیگناڵی هەڵواسراو (X)، شۆرت (E)، یان ناجێگیری هەیە.',
        buildFailed: 'نەتوانرا بازنە لەم هاوکێشەیەوە دروست بکرێت.',
      },
    },
  },
};

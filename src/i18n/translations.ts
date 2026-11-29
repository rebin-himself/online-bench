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
  },
};

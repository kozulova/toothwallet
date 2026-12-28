import {
  type AttachmentKind,
  type ExpenseCategory,
  type Language,
  localDate,
  type TreatmentType,
} from '@toothwallet/domain';

/** Text of the PDF in every language. The web app keeps its own texts in i18n. */
interface PdfText {
  title: string;
  types: Record<TreatmentType | ExpenseCategory, string>;
  kinds: Record<AttachmentKind, string>;
  /** Forms by plural category of the language. "other" is used where one is missing. */
  visits: Partial<Record<Intl.LDMLPluralRule, string>>;
  treatedTeeth: Partial<Record<Intl.LDMLPluralRule, string>>;
  exported: (date: string) => string;
  disclaimer: string;
  page: (number: number, count: number) => string;
  exportDate: string;
  period: string;
  contents: string;
  from: (date: string) => string;
  until: (date: string) => string;
  allDates: string;
  visitsTitle: string;
  noVisits: string;
  noClinic: string;
  tooth: string;
  teeth: string;
  notes: string;
  files: string;
  byTooth: string;
  toothNumbers: string;
  date: string;
  treatment: string;
  expenses: string;
  expensesOfVisits: string;
  noExpenses: string;
  paidOn: string;
  expense: string;
  clinic: string;
  amount: string;
  total: string;
  clinics: string;
  name: string;
  address: string;
  phone: string;
}

const TEXT: Record<Language, PdfText> = {
  en: {
    title: 'Dental history',
    types: {
      consultation: 'Consultation',
      diagnostics: 'Diagnostics',
      cleaning: 'Cleaning',
      filling: 'Filling',
      root_canal: 'Root canal',
      extraction: 'Extraction',
      crown: 'Crown',
      implant: 'Implant',
      orthodontics: 'Orthodontics',
      surgery: 'Surgery',
      medication: 'Medication',
      other: 'Other',
    },
    kinds: {
      xray: 'X-ray',
      receipt: 'Receipt',
      treatment_plan: 'Treatment plan',
      photo: 'Photo',
      other: 'Other',
    },
    visits: { one: 'visit', other: 'visits' },
    treatedTeeth: { one: 'treated tooth', other: 'treated teeth' },
    exported: (date) => `Exported ${date}`,
    disclaimer: 'Personal records kept by the user. Not issued or checked by a clinic.',
    page: (number, count) => `Page ${number} of ${count}`,
    exportDate: 'Export date',
    period: 'Period',
    contents: 'Contents',
    from: (date) => `From ${date}`,
    until: (date) => `Until ${date}`,
    allDates: 'All dates',
    visitsTitle: 'Visits',
    noVisits: 'No dental visits in this period.',
    noClinic: 'No clinic recorded',
    tooth: 'Tooth',
    teeth: 'Teeth',
    notes: 'Notes',
    files: 'Files',
    byTooth: 'Treatments by tooth',
    toothNumbers: 'Tooth numbers use FDI notation.',
    date: 'Date',
    treatment: 'Treatment',
    expenses: 'Expenses',
    expensesOfVisits:
      'Expenses of a visit are listed with the visit, whenever they were paid. Payments for visits ' +
      'outside this period are not included.',
    noExpenses: 'No expenses in this period.',
    paidOn: 'Paid on',
    expense: 'Expense',
    clinic: 'Clinic',
    amount: 'Amount',
    total: 'Total',
    clinics: 'Clinics',
    name: 'Name',
    address: 'Address',
    phone: 'Phone',
  },
  uk: {
    title: 'Стоматологічна історія',
    types: {
      consultation: 'Консультація',
      diagnostics: 'Діагностика',
      cleaning: 'Чищення',
      filling: 'Пломба',
      root_canal: 'Лікування каналів',
      extraction: 'Видалення',
      crown: 'Коронка',
      implant: 'Імплант',
      orthodontics: 'Ортодонтія',
      surgery: 'Хірургія',
      medication: 'Ліки',
      other: 'Інше',
    },
    kinds: {
      xray: 'Рентген',
      receipt: 'Квитанція',
      treatment_plan: 'План лікування',
      photo: 'Фото',
      other: 'Інше',
    },
    visits: { one: 'візит', few: 'візити', many: 'візитів', other: 'візиту' },
    treatedTeeth: {
      one: 'лікований зуб',
      few: 'ліковані зуби',
      many: 'лікованих зубів',
      other: 'лікованого зуба',
    },
    exported: (date) => `Створено ${date}`,
    disclaimer: 'Особисті записи користувача. Не видано й не перевірено клінікою.',
    page: (number, count) => `Сторінка ${number} з ${count}`,
    exportDate: 'Створено',
    period: 'Період',
    contents: 'Зміст',
    from: (date) => `Від ${date}`,
    until: (date) => `До ${date}`,
    allDates: 'Увесь час',
    visitsTitle: 'Візити',
    noVisits: 'За цей період візитів немає.',
    noClinic: 'Клініку не вказано',
    tooth: 'Зуб',
    teeth: 'Зуби',
    notes: 'Нотатки',
    files: 'Файли',
    byTooth: 'Процедури за зубами',
    toothNumbers: 'Номери зубів наведено за системою FDI.',
    date: 'Дата',
    treatment: 'Процедура',
    expenses: 'Витрати',
    expensesOfVisits:
      'Витрати на візит наведено разом із візитом, незалежно від дати оплати. Оплати за візити ' +
      'поза цим періодом не враховано.',
    noExpenses: 'За цей період витрат немає.',
    paidOn: 'Оплачено',
    expense: 'Витрата',
    clinic: 'Клініка',
    amount: 'Сума',
    total: 'Разом',
    clinics: 'Клініки',
    name: 'Назва',
    address: 'Адреса',
    phone: 'Телефон',
  },
};

/** The calendar date of a moment on this computer: "2026-12-01". */
export const localDay = (timestamp: string): string => localDate(new Date(timestamp));

/** The texts and formats of one language. */
export function pdfText(language: Language) {
  const text = TEXT[language];
  const shortMonth = new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' });
  const pluralRules = new Intl.PluralRules(language);
  const [groups, point] = language === 'uk' ? ['\u00A0', ','] : [',', '.'];

  /** "1 Dec 2026" for "2026-12-01", in every time zone. */
  const formatDate = (date: string): string => {
    const [year, , day] = date.split('-');
    return `${Number(day)} ${shortMonth.format(new Date(date))} ${year}`;
  };

  return {
    ...text,
    formatDate,

    formatPeriod({ from, to }: { from: string | null; to: string | null }): string {
      if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
      if (from) return text.from(formatDate(from));
      if (to) return text.until(formatDate(to));
      return text.allDates;
    },

    /** "1,200.50" for "1200.50". Works on the text only, so every digit stays exact. */
    formatAmount(amount: string): string {
      const [integer = '', fraction] = amount.split('.');
      const grouped = integer.replace(/\B(?=(\d{3})+$)/g, groups);
      return fraction === undefined ? grouped : `${grouped}${point}${fraction}`;
    },

    count: (count: number, forms: PdfText['visits']): string =>
      `${count} ${forms[pluralRules.select(count)] ?? forms.other ?? ''}`,
  };
}
export type LocalizedPdfText = ReturnType<typeof pdfText>;

import type { Lang } from "./languages";

/**
 * The texts of the example cards, keyed by the English version in demo.ts. Names of companies and
 * people stay as they are; anything missing here is shown in English.
 */
export const EXAMPLE_TEXTS: Record<string, Record<Exclude<Lang, "en">, string>> = {
  // roles
  "Junior Python developer": { sk: "Junior Python vývojár", cs: "Junior Python vývojář", de: "Junior Python-Entwickler" },
  "Junior software tester": { sk: "Junior softvérový tester", cs: "Junior softwarový tester", de: "Junior Softwaretester" },
  "AI automation junior": {
    sk: "Junior pre AI automatizáciu",
    cs: "Junior pro AI automatizaci",
    de: "Junior KI-Automatisierung",
  },
  "IT support engineer": { sk: "Inžinier IT podpory", cs: "Inženýr IT podpory", de: "IT-Support-Ingenieur" },
  "Helpdesk technician": { sk: "Technik helpdesku", cs: "Technik helpdesku", de: "Helpdesk-Techniker" },
  "Automation intern": { sk: "Stážista v automatizácii", cs: "Stážista v automatizaci", de: "Praktikant Automatisierung" },
  "Junior DevOps engineer": { sk: "Junior DevOps inžinier", cs: "Junior DevOps inženýr", de: "Junior DevOps-Ingenieur" },
  "QA tester": { sk: "QA tester", cs: "QA tester", de: "QA-Tester" },
  "IT support (1st line)": { sk: "IT podpora (1. úroveň)", cs: "IT podpora (1. úroveň)", de: "IT-Support (1st Level)" },
  "Junior QA engineer": { sk: "Junior QA inžinier", cs: "Junior QA inženýr", de: "Junior QA-Ingenieur" },
  "Junior data analyst": { sk: "Junior dátový analytik", cs: "Junior datový analytik", de: "Junior Datenanalyst" },
  "IT support specialist": { sk: "Špecialista IT podpory", cs: "Specialista IT podpory", de: "IT-Support-Spezialist" },
  "Data engineer intern": { sk: "Stážista, dátový inžinier", cs: "Stážista, datový inženýr", de: "Praktikant Data Engineering" },
  "Helpdesk L1": { sk: "Helpdesk L1", cs: "Helpdesk L1", de: "Helpdesk L1" },
  "IT technician": { sk: "IT technik", cs: "IT technik", de: "IT-Techniker" },
  "Junior tester": { sk: "Junior tester", cs: "Junior tester", de: "Junior Tester" },

  // places and sources
  Remote: { sk: "Na diaľku", cs: "Na dálku", de: "Remote" },
  "Bratislava, hybrid": { sk: "Bratislava, hybridne", cs: "Bratislava, hybridně", de: "Bratislava, hybrid" },
  "Brno, hybrid": { sk: "Brno, hybridne", cs: "Brno, hybridně", de: "Brno, hybrid" },
  Referral: { sk: "Odporúčanie", cs: "Doporučení", de: "Empfehlung" },
  "Company website": { sk: "Web firmy", cs: "Web firmy", de: "Firmenwebsite" },

  // pay and people
  "1 900 € gross": { sk: "1 900 € v hrubom", cs: "1 900 € hrubého", de: "1 900 € brutto" },
  "1 600–1 900 € gross": { sk: "1 600 – 1 900 € v hrubom", cs: "1 600 – 1 900 € hrubého", de: "1 600–1 900 € brutto" },
  "1 500–1 900 € gross": { sk: "1 500 – 1 900 € v hrubom", cs: "1 500 – 1 900 € hrubého", de: "1 500–1 900 € brutto" },
  "48–60k CZK": { sk: "48 – 60 tis. Kč", cs: "48 – 60 tis. Kč", de: "48–60 Tsd. CZK" },
  "Marek, a friend of Lucia's": { sk: "Marek, Luciin kamarát", cs: "Marek, Luciin kamarád", de: "Marek, ein Freund von Lucia" },

  // next steps
  "Answer the offer": { sk: "Odpovedať na ponuku", cs: "Odpovědět na nabídku", de: "Auf das Angebot antworten" },
  "Technical interview": { sk: "Technický pohovor", cs: "Technický pohovor", de: "Technisches Gespräch" },
  "Send the test task": { sk: "Poslať testovaciu úlohu", cs: "Poslat testovací úkol", de: "Testaufgabe abschicken" },
  "Apply by": { sk: "Prihlásiť sa do", cs: "Přihlásit se do", de: "Bewerben bis" },

  // notes
  "Offer in writing. 1 900 € gross, 25 days off, laptop. Start in January.": {
    sk: "Ponuka písomne. 1 900 € v hrubom, 25 dní dovolenky, notebook. Nástup v januári.",
    cs: "Nabídka písemně. 1 900 € hrubého, 25 dní dovolené, notebook. Nástup v lednu.",
    de: "Angebot schriftlich. 1 900 € brutto, 25 Urlaubstage, Laptop. Beginn im Januar.",
  },
  "First call went well. Second round is with the QA lead: expect questions about test cases and a bug report.": {
    sk: "Prvý telefonát dopadol dobre. Druhé kolo je s vedúcim QA: čakaj otázky na testovacie prípady a hlásenie chyby.",
    cs: "První telefonát dopadl dobře. Druhé kolo je s vedoucím QA: čekej otázky na testovací případy a hlášení chyby.",
    de: "Das erste Telefonat lief gut. Die zweite Runde ist mit der QA-Leitung: Fragen zu Testfällen und einem Fehlerbericht erwarten.",
  },
  "Test task: automate an invoice inbox. Two days for it.": {
    sk: "Testovacia úloha: automatizovať schránku s faktúrami. Sú na to dva dni.",
    cs: "Testovací úkol: automatizovat schránku s fakturami. Jsou na to dva dny.",
    de: "Testaufgabe: ein Postfach für Rechnungen automatisieren. Zwei Tage Zeit.",
  },
  "Interview with the IT manager. They said they'd let me know within a week.": {
    sk: "Pohovor s IT manažérom. Vraj sa ozvú do týždňa.",
    cs: "Pohovor s IT manažerem. Prý se ozvou do týdne.",
    de: "Gespräch mit dem IT-Leiter. Sie wollten sich innerhalb einer Woche melden.",
  },
  "Wants Docker and some Linux. Mention the Compose setup.": {
    sk: "Chcú Docker a trochu Linuxu. Spomenúť nastavenie Compose.",
    cs: "Chtějí Docker a trochu Linuxu. Zmínit nastavení Compose.",
    de: "Gefragt sind Docker und etwas Linux. Das Compose-Setup erwähnen.",
  },
  "They ask for Playwright or Selenium. Link the e2e tests from the portfolio.": {
    sk: "Pýtajú Playwright alebo Selenium. Priložiť odkaz na e2e testy z portfólia.",
    cs: "Chtějí Playwright nebo Selenium. Přiložit odkaz na e2e testy z portfolia.",
    de: "Gefragt ist Playwright oder Selenium. Die E2E-Tests aus dem Portfolio verlinken.",
  },
  "SQL test in the process.": {
    sk: "Súčasťou výberu je test z SQL.",
    cs: "Součástí výběru je test z SQL.",
    de: "Im Verfahren gibt es einen SQL-Test.",
  },
  "Shift work? Ask before applying.": {
    sk: "Práca na zmeny? Opýtať sa pred odoslaním prihlášky.",
    cs: "Práce na směny? Zeptat se před odesláním přihlášky.",
    de: "Schichtarbeit? Vor der Bewerbung nachfragen.",
  },
  "Rejected after the second round: they wanted more cloud experience.": {
    sk: "Zamietnutie po druhom kole: chceli viac skúseností s cloudom.",
    cs: "Zamítnutí po druhém kole: chtěli víc zkušeností s cloudem.",
    de: "Absage nach der zweiten Runde: Sie wollten mehr Cloud-Erfahrung.",
  },
  "Two hours of commuting each way.": {
    sk: "Dve hodiny dochádzania jedným smerom.",
    cs: "Dvě hodiny dojíždění jedním směrem.",
    de: "Zwei Stunden Fahrt pro Strecke.",
  },
};

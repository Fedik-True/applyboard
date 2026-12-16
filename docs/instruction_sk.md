# applyboard: návod na použitie

*English version: [instruction.md](instruction.md)*

Všetko, čo sa dá v applyboarde robiť, v poradí, v akom to budeš asi potrebovať.

**Obsah**

1. [Prvé spustenie](#1-prvé-spustenie)
2. [Čo je na obrazovke](#2-čo-je-na-obrazovke)
3. [Jazyk](#3-jazyk)
4. [Pridanie prihlášky](#4-pridanie-prihlášky)
5. [Hľadanie práce](#5-hľadanie-práce)
6. [Dátumy a časy](#6-dátumy-a-časy)
7. [Otvorenie, úprava a vymazanie karty](#7-otvorenie-úprava-a-vymazanie-karty)
8. [Presúvanie kariet medzi stĺpcami](#8-presúvanie-kariet-medzi-stĺpcami)
9. [Čo ťa čaká: pripomienky](#9-čo-ťa-čaká-pripomienky)
10. [Pripomienky vo vlastnom kalendári](#10-pripomienky-vo-vlastnom-kalendári)
11. [Poznámky](#11-poznámky)
12. [Hľadanie](#12-hľadanie)
13. [Štatistiky](#13-štatistiky)
14. [Záloha, export a import](#14-záloha-export-a-import)
15. [Klávesové skratky](#15-klávesové-skratky)
16. [Na mobile](#16-na-mobile)
17. [Desktopová aplikácia](#17-desktopová-aplikácia)
18. [Účet: rovnaké karty všade](#18-účet-rovnaké-karty-všade)
19. [Kde sú tvoje dáta](#19-kde-sú-tvoje-dáta)
20. [Keď sa niečo pokazí](#20-keď-sa-niečo-pokazí)

## 1. Prvé spustenie

1. **Nainštaluj aplikáciu** podľa [časti 17](#17-desktopová-aplikácia). Bez inštalácie sa dá používať aj na [verejnej stránke](https://fedik-true.github.io/applyboard/), iba bez hľadania práce.
2. **Vytvor si účet alebo ho preskoč.** Desktopová aplikácia ho ponúkne pri prvom spustení. S účtom máš svoje karty na každom počítači, kde sa prihlásiš, a ostatní používatelia ich nevidia. Treba naň pozývací kód od správcu aplikácie ([časť 18](#18-účet-rovnaké-karty-všade)). **Pokračovať bez účtu** to preskočí a vrátiť sa k tomu môžeš kedykoľvek.
3. **Prihlás sa do AI**, ak má aplikácia hľadať prácu za teba. Vyberieš si Claude, Gemini alebo Codex a cez terminál sa prihlásiš vlastným účtom u daného poskytovateľa ([časť 5](#5-hľadanie-práce)).

Sú to dve rôzne prihlásenia. Účet v applyboarde uchováva tvoje karty, účet AI slúži na hľadanie. Jedno funguje aj bez druhého.

**Ukážky.** Nový účet začína s prázdnou nástenkou. Bez účtu sa aplikácia otvorí so 17 vymyslenými prihláškami, aby sa dalo všetko vyskúšať bez písania. Pás navrchu ponúka dve možnosti:

- **Začať vlastnú nástenku** odstráni ukážky. Karty, ktoré si medzitým pridáš, zostanú. Zostanú aj ukážky, ktoré prepíšeš: keď na ukážke zmeníš text, je tvoja.
- **Nechať ukážky** iba skryje tento pás.

Bez účtu sa ukážky dajú kedykoľvek vrátiť cez menu: **⋯ → Zobraziť ukážkové dáta**. Kým je pás zobrazený, ich dátumy sa posúvajú spolu s kalendárom, takže vždy vyzerajú aktuálne.

## 2. Čo je na obrazovke

![Nástenka](screenshots/board-sk.png)

| Časť | Na čo slúži |
| --- | --- |
| **Nástenka / Štatistiky** | Prepína medzi kartami a číslami |
| **Vlajka** | Jazyk |
| **Mesiac / slnko** | Prepne na tmavý alebo svetlý režim |
| **Hľadať** | Filtruje karty (iba na nástenke) |
| **⋯** | Záloha, exporty, import, ukážky, vymazanie všetkého |
| **Aktualizovať** | Objaví sa iba v desktopovej aplikácii, keď vyjde nová verzia |
| **Postavička** | Tvoj účet. Bodka znamená, že je prihlásený; červená, že niektoré zmeny ešte nie sú v účte. |
| **+ Pridať** | Nová prihláška |
| **Vyhľadať prácu / Obnoviť ponuky** | Prehľadá za teba pracovné portály (iba keď aplikácia beží na tvojom počítači) |
| **Čo ťa čaká** | Čo si žiada tvoju pozornosť, najnaliehavejšie ako prvé |
| **Päť stĺpcov** | V akom stave je ktorá prihláška |

Päť stĺpcov:

| Stĺpec | Čo tam patrí |
| --- | --- |
| **Chcem sa prihlásiť** | Ponuky, ktoré ťa zaujali, ale prihláška ešte neodišla |
| **Prihlásené** | Prihláška je odoslaná a čakáš |
| **Pohovory** | Telefonáty, pohovory, testovacie úlohy |
| **Ponuka** | Chcú ťa |
| **Uzavreté** | Zamietnutia, prihlášky bez odpovede, stiahnuté prihlášky aj práca, ktorú prijmeš |

Veľké číslo je počet kariet v stĺpci. Tlačidlo **+** vedľa neho pridá kartu priamo do tohto stĺpca.

**Svetlý a tmavý režim.** Aplikácia sa najprv riadi tvojím systémom. Mesiac alebo slnko vedľa vlajky režim prepne a odvtedy platí tvoja voľba, na každom zariadení zvlášť.

## 3. Jazyk

Klikni na vlajku vpravo hore, naľavo od vyhľadávania, a vyber si zo zoznamu **SK**, **CZ**, **DE** alebo **EN**. Vlajka ukazuje práve zvolený jazyk. Všetko sa prepne naraz, aj ukážkové karty, a aplikácia si voľbu zapamätá. Tvoje vlastné texty sa nikdy neprekladajú.

Pri prvej návšteve si aplikácia vyberie jazyk prehliadača. Ak to nie je žiadny z týchto štyroch, začne v angličtine.

## 4. Pridanie prihlášky

Klikni na **+ Pridať**, stlač **N** alebo použi **+** v hlavičke stĺpca.

![Formulár](screenshots/editor-sk.png)

Povinné sú iba **Firma** a **Pozícia**.

| Pole | Poznámka |
| --- | --- |
| **Firma** | Ak ju už na nástenke máš, formulár ukáže, na akú pozíciu a v akom stave. Pridať ju môžeš aj tak. |
| **Pozícia** | Názov pracovného miesta |
| **Stav** | Stĺpec, do ktorého karta pôjde |
| **Dátum prihlásenia** | Deň odoslania. Prázdne pole znamená dnes. Pri *Chcem sa prihlásiť* sa nezobrazuje. |
| **Prečo sa to skončilo** | Iba pri *Uzavreté*: zamietnutá, bez odpovede, stiahnutá z mojej strany, ponuku odmietam, ponuka prijatá |
| **Ďalší krok** | Čo, kedy a prípadne o koľkej. Z tohto vznikajú pripomienky. |
| **Miesto, Plat, Kontakt** | Voľný text |
| **Zdroj ponuky** | Kde sa ponuka našla. Štatistiky zdroje porovnávajú, preto sa ho oplatí vyplniť. |
| **Inzerát** | Celá adresa, ktorá sa začína na `https://`. Odkaz **Otvoriť** vedľa nej otvorí inzerát na novej karte. |
| **Poznámky** | Čokoľvek. Pozri [Poznámky](#11-poznámky). |

**Ďalší krok** a **Zdroj ponuky** pri písaní ponúkajú návrhy, ale napísať môžeš čokoľvek.

Pri *uzavretej* prihláške môže **Dátum prihlásenia** zostať prázdny, ak prihláška nikdy neodišla, napríklad preto, že inzerát zmizol. V štatistikách sa potom neráta medzi odoslané.

## 5. Hľadanie práce

Aplikácia vie za teba prehľadať slovenské a české pracovné portály a nájdené ponuky vložiť do stĺpca *Chcem sa prihlásiť*.

**Čo na to treba.** [Desktopovú aplikáciu](#17-desktopová-aplikácia) (alebo projekt spustený cez `npm run dev`) a v tom istom počítači jednu z troch AI, prihlásenú tvojím vlastným účtom:

| AI | Program | Čím sa prihlásiš | Príkaz na prihlásenie | Model |
| --- | --- | --- | --- | --- |
| **Claude** | [Claude Code](https://code.claude.com/docs) | platené predplatné Claude | `claude auth login` | Claude Sonnet 5.5 |
| **Gemini** | [Antigravity CLI](https://antigravity.google) | účet Google, stačí aj bezplatný | `agy login` | Gemini 4 Hydrogen |
| **Codex** | [Codex CLI](https://developers.openai.com/codex) | účet ChatGPT, stačí aj bezplatný | `codex login` | GPT-6 Luna |

Bezplatné účty majú nižšie limity a Google aj OpenAI ich môžu kedykoľvek zmeniť. Keď sa limit minie, aplikácia to povie a môžeš zvoliť inú AI.

**Výber AI a prihlásenie.** AI si vyberieš dole vo formulári **Vyhľadať prácu**; kým to neurobíš, je to Claude. Riadok pod výberom hovorí, či je na tomto počítači prihlásená. Ak nie je, formulár ukáže, čo treba:

1. **Nainštaluj program**, ak chýba. Skopíruj príkaz z formulára a vlož ho do terminálu, na Windowse do PowerShellu.
2. **Otvor terminál** tlačidlom **Otvoriť terminál**. Spustí sa v ňom príkaz na prihlásenie z tabuľky. Keď prepneš na AI, ktorá je nainštalovaná, ale nie je prihlásená, terminál sa otvorí sám.
3. **Potvrď prihlásenie v prehliadači**, ktorý sa z terminálu otvorí, a to vlastným účtom. Formulár si to do pár sekúnd všimne sám.

Ak AI nie je prihlásená vo chvíli, keď si v applyboarde vytvoríš účet alebo sa doň prihlásiš, hneď potom sa tie isté kroky ukážu v samostatnom okne, napríklad **Pripojiť Claude**. **Neskôr** ho zavrie a vrátiť sa k nemu môžeš cez riadok pod tlačidlom **Vyhľadať prácu**.

Na každom počítači sa prihlásiš raz a každý počítač si pamätá vlastnú voľbu AI. Aplikácia nikdy nevidí tvoje heslo ani prihlásenie. Na verejnej stránke sa tlačidlá nezobrazia, pretože webová stránka nevie čítať iné stránky ani spustiť program.

**Prvé hľadanie.** Klikni na **Vyhľadať prácu** nad nástenkou.

![Formulár hľadania](screenshots/search-sk.png)

| Pole | Poznámka |
| --- | --- |
| **Aká práca** | Vlastnými slovami a v ľubovoľnom jazyku. AI si sama odvodí, čo hľadať po slovensky, česky a anglicky. |
| **Kde** | Mesto, obec alebo celá krajina. Pri práci na diaľku môže zostať prázdne. |
| **Vzdialenosť odtiaľ** | Vzdušnou čiarou. Rátajú sa aj blízke miesta za hranicou. |
| **Aj práca úplne na diaľku** | Pridá prácu, ktorá sa robí iba z domu, nech je firma kdekoľvek |
| **Čo je ešte dôležité** | Prax, plat, pracovný čas, čo naopak nechceš |
| **Nových ponúk najviac** | 5 až 25 na jedno hľadanie |
| **Ktorá AI bude hľadať** | Claude, Gemini alebo Codex |

Hľadanie trvá asi minútu až dve. Aplikáciu môžeš medzitým používať, ale stránku nezatváraj ani neobnovuj: hľadanie by sa tým zastavilo, rovnako ako tlačidlom **Zrušiť**.

Ponuky sa objavia navrchu stĺpca *Chcem sa prihlásiť*, najvhodnejšie ako prvé. Majú vyplnenú firmu, pozíciu, miesto, plat, kontakt, portál, na ktorom sa našli, odkaz na skutočný inzerát a v poznámkach krátke zhrnutie. Čo v inzeráte nie je, zostane prázdne. Ak ich nechceš, klikni do 8 sekúnd na **Späť** a všetky zmiznú.

Inzeráty zverejnené pred viac ako dvoma mesiacmi sa vynechajú. Posledný riadok poznámok hovorí, kedy bol inzerát zverejnený. Niekoľko portálov to neuvádza a v poznámke je potom práve to: taký inzerát si najprv over.

**Obnoviť ponuky** jedným kliknutím zopakuje posledné hľadanie a pridá iba to, čo je nové. Vynechá:

- každý inzerát, ktorý už máš na nástenke, v ktoromkoľvek stĺpci,
- tú istú prácu na inom portáli, ak sa zhoduje firma a názov pozície,
- inzeráty, ktoré ti už ponúklo, aj keď je ich karta medzitým vymazaná,
- inzeráty, ktoré AI už vyhodnotila ako nevhodné.

Ak sa hodí viac inzerátov, než dovolí limit, zvyšok prinesie ďalšie obnovenie. Ak chceš začať úplne odznova, použi opäť **Vyhľadať prácu**: formulár si pamätá, čo bolo vyplnené naposledy, a vynechá sa potom iba to, čo je na nástenke.

Po kliknutí na riadok s posledným hľadaním uvidíš, ktoré portály sa prečítali a ktoré neodpovedali.

**Ktoré portály.** Je ich 34:

- **Slovensko:** Profesia.sk, Kariéra.sk, Worki.sk, Pretlak, Práca za rohom, No Fluff Jobs, Brigada.sk, Fajn brigády, Bazoš.sk, Lugera, Trenkwalder, Talent Solutions
- **Česko:** Jobs.cz, Prace.cz, StartupJobs, Profesia.cz, JenPráce, Práce za rohem, Easy-práce, DobráPráce, Práce-brigády, Talent.com, Jobstack.it, Cocuma, Expats.cz, KdeJePráce, Pracomat, Flek.cz, Kariera.cz, No Fluff Jobs, Randstad, ManpowerGroup, GastroJobs, Bazoš.cz

LinkedIn, Indeed, Glassdoor, Volnamista.cz, Careerjet, Jooble a niekoľko menších chýba preto, že programom čítanie nedovoľujú. Štátny portál sluzbyzamestnanosti.gov.sk ukazuje zoznam až po prihlásení. Tieto sa oplatí pozrieť osobne.

**Čo to stojí.** Nič navyše, ale každé hľadanie sa počíta do limitov účtu, ktorým je AI prihlásená. Vždy sa použije model z tabuľky so stredným úsilím (medium effort). Kľúče API, pri ktorých sa platí za použitie, aplikácia nepoužíva. Obnovenie spotrebuje menej, pretože sa pozerá iba na nové inzeráty.

**Dobré vedieť.** AI vyberá a zhŕňa, preto si pred prihlásením prečítaj samotný inzerát. Vzdialenosti sú jej odhad a menší portál môže mať výpadok alebo zmeniť svoje stránky. Čo hľadáš, si pamätá toto zariadenie, a ak máš účet, tak aj účet.

## 6. Dátumy a časy

Dátumy sú vždy v tvare **DD.MM.RRRR** a časy **HH:MM** v 24-hodinovom formáte, v každom jazyku a bez ohľadu na nastavenie prehliadača.

![Výber dátumu](screenshots/calendar-sk.png)

Dátum napíš alebo vyber z kalendára pod malou ikonou. Písať môžeš aj skrátene, aplikácia to po opustení poľa upraví:

| Napíšeš | Dostaneš |
| --- | --- |
| `1.2.2027`, `1. 2. 2027`, `1/2/2027`, `01022027`, `1.2.27` | `01.02.2027` |
| `9`, `9:00`, `9.00`, `900` | `09:00` |
| `1430` | `14:30` |

Prvý je vždy deň. Dátumy, ktoré neexistujú (31.02.), a časy ako `2:30 PM` sa neuložia a formulár na ne upozorní. **Dátum prihlásenia** nemôže byť v budúcnosti.

V kalendári sa šípkami posúvaš o deň alebo o týždeň, klávesmi **Page Up** a **Page Down** o mesiac, **Enter** deň vyberie a **Escape** zavrie iba kalendár.

## 7. Otvorenie, úprava a vymazanie karty

Kartu **otvoríš** kliknutím, alebo ju vyber klávesom Tab a stlač Enter. Tú istú kartu otvorí aj kliknutie na riadok v časti *Čo ťa čaká*.

**Uložiť** uloží zmeny. **Zrušiť** alebo **×** zavrie formulár bez uloženia.

Ak máš vo formulári zmeny a stlačíš **Escape** alebo klikneš mimo neho, aplikácia sa najprv opýta **Zahodiť zmeny?** Druhé stlačenie Escape ich zahodí. Aj prehliadač sa opýta, ak chceš zavrieť alebo obnoviť stránku s neuloženým formulárom.

**História** v spodnej časti formulára ukazuje, kedy sa karta dostala do ktorého stavu. Ak opravíš *Dátum prihlásenia*, história sa prispôsobí.

**Vymazať** je vľavo dole a ešte raz sa opýta. Potom máš 8 sekúnd na kliknutie na **Späť** v správe v spodnej časti obrazovky.

## 8. Presúvanie kariet medzi stĺpcami

- **Myšou:** kartu potiahni. Pustením medzi ostatné určíš jej miesto, pustením do prázdneho priestoru pod nimi ju dáš na koniec.
- **Dotykom:** kartu na chvíľu podrž a potom ťahaj.
- **Klávesnicou:** kartu vyber klávesom Tab, **medzerníkom** ju zdvihni, posúvaj šípkami a **medzerníkom** ju polož. **Escape** presun zruší.
- **Vo formulári:** zmeň **Stav** a ulož.

Čo sa stane samo:

- Pri presune zo stĺpca *Chcem sa prihlásiť* sa **Dátum prihlásenia** nastaví na dnešok. Vo formulári ho môžeš opraviť.
- Pri presune do stĺpca *Uzavreté* sa zruší ďalší krok. Dôvod doplníš po otvorení karty.
- Ak karta skončí omylom v zlom stĺpci a v ten istý deň ju vrátiš, v histórii po tom nezostane stopa.

Počas hľadania sa karty dajú otvoriť, ale nie presúvať.

## 9. Čo ťa čaká: pripomienky

Zoznam navrchu zhŕňa všetko, čo si žiada tvoju pozornosť. Každý druh má vlastnú značku, takže sa dajú rozlíšiť aj bez farieb:

| Značka | Význam | Kedy sa objaví |
| --- | --- | --- |
| Plný červený štvorec | Po termíne | Naplánovaný deň už prešiel |
| Spolovice vyplnený červený štvorec | Dnes | Krok je naplánovaný na dnes |
| Plný čierny štvorec | Blíži sa | Krok je do 7 dní |
| Prázdny štvorec | Čas pripomenúť sa | 7 dní bez odpovede po odoslaní alebo 10 dní bez správy po pohovore |
| Bodkovaný štvorec | Asi z toho nič nebude | 30 dní bez odpovede |

Tlačidlá v riadkoch:

- **Hotovo** zruší krok, ktorý je dnes alebo po termíne.
- **Pripomenuté** skryje pripomienku a čakanie sa začne rátať odznova.
- **Uzavrieť bez odpovede** presunie prihlášku do stĺpca *Uzavreté* s dôvodom *Bez odpovede*.

Po každom z nich máš 8 sekúnd na kliknutie na **Späť**.

Zoznam ukazuje štyri položky, ostatné zobrazí **Zobraziť všetky**. Prihláška s naplánovaným krokom pripomienku na ozvanie sa nedostane, pretože už vieš, čo bude ďalej.

## 10. Pripomienky vo vlastnom kalendári

Keď je aplikácia zatvorená, upozorniť ťa nevie. Tvoj kalendár áno:

- **Jeden krok:** otvor kartu a pod *Ďalším krokom* klikni na **Pridať do kalendára**.
- **Všetky naraz:** **⋯ → Exportovať plánované kroky**. Zahŕňa dnešné a neskoršie.

V oboch prípadoch sa stiahne súbor `.ics`. Otvor ho alebo ho importuj do kalendára Google, Apple či Outlook. Krok s časom bude hodinová udalosť s upozornením hodinu vopred. Krok bez času bude celodenná udalosť s upozornením o 09:00.

Kalendár dostane kópiu. Ak neskôr v applyboarde zmeníš termín, exportuj krok znova.

## 11. Poznámky

Do poznámok sa zmestí 20 000 znakov. Tlačidlo **Pridať poznámku s dátumom** pod nimi pridá riadok s aktuálnym dátumom a časom a kurzor nechá za ním:

```
10.12.2026 14:05 – volala Petra z HR, druhé kolo budúci týždeň
```

Jedna karta tak drží denník celého výberového konania.

## 12. Hľadanie

Píš do vyhľadávacieho poľa navrchu alebo odkiaľkoľvek stlač **/**. Prehľadáva firmu, pozíciu, miesto, plat, zdroj, kontakt, poznámky aj ďalší krok.

- Ak zadáš viac slov, musia sedieť všetky: `bratislava linkedin`.
- Na dĺžňoch, mäkčeňoch a veľkosti písmen nezáleží: `serverovna` nájde *Serverovňa*.

Stĺpce potom ukazujú napríklad *2 z 6*. Hľadanie ukončí **Escape** alebo **Zrušiť**.

## 13. Štatistiky

![Štatistiky](screenshots/stats-sk.png)

- **Odoslané prihlášky:** a koľko z nich ešte čaká na odpoveď.
- **Odpovedali:** podiel prihlášok s akoukoľvek odpoveďou, vrátane zamietnutí. Ticho a stiahnuté prihlášky sa za odpoveď nerátajú.
- **Pozvali na pohovor:** podiel prihlášok, ktoré viedli k pohovoru.
- **Obvyklé čakanie na odpoveď:** medián počtu dní od odoslania po prvú odpoveď.
- **Prihlášky po týždňoch:** posledných 10 týždňov. Počet sa ukáže po prejdení myšou nad stĺpec alebo cez **Zobraziť ako tabuľku**.
- **Ako ďaleko sa dostali:** koľko prihlášok sa niekedy dostalo do ktorého stavu.
- **Ako sa skončili:** dôvody pri uzavretých.
- **Odkiaľ prišli pohovory:** porovnáva miesta, kde ponuky nachádzaš.

Ponuky v stĺpci *Chcem sa prihlásiť* sa nerátajú. Pri malom počte prihlášok percentá veľmi skáču, preto ich neber príliš vážne.

## 14. Záloha, export a import

![Menu](screenshots/menu-sk.png)

Všetko je v menu **⋯**.

| Položka | Čo urobí |
| --- | --- |
| **Exportovať zálohu** (JSON) | Celá nástenka v jednom súbore. Iba tento súbor sa dá importovať späť. |
| **Exportovať do tabuľky** (CSV) | Tabuľka pre Excel, LibreOffice alebo Google Sheets s nadpismi v aktuálnom jazyku |
| **Exportovať plánované kroky** (ICS) | Udalosti do kalendára |
| **Importovať zálohu…** | Načíta zálohu JSON. **Nahradí** aktuálnu nástenku a najprv sa opýta. **Späť** do 8 sekúnd vráti pôvodnú. |
| **Zobraziť ukážkové dáta** | Nahradí nástenku ukážkami a najprv sa opýta. Aj tu funguje **Späť**. |
| **Vymazať všetko…** | Vyprázdni nástenku a najprv sa opýta. Nedá sa to vrátiť. |

**Prechod na iný počítač alebo prehliadač:** prihlás sa tam do toho istého [účtu](#18-účet-rovnaké-karty-všade). Bez účtu exportuj zálohu, prenes súbor a tam ho importuj.

S účtom zmení import aj **Vymazať všetko…** nástenku na všetkých tvojich zariadeniach a **Zobraziť ukážkové dáta** v menu nie je.

**Zálohu si urob z času na čas** a vždy pred vymazaním údajov prehliadača.

## 15. Klávesové skratky

| Kláves | Čo urobí |
| --- | --- |
| **N** | Nová prihláška |
| **/** | Hľadanie |
| **Tab**, **Enter** | Výber a otvorenie karty |
| **medzerník**, šípky, **medzerník** | Zdvihnutie, presun a položenie karty |
| **Escape** | Zruší presun alebo hľadanie, zavrie menu, kalendár alebo formulár |
| **↑ ↓** | Pohyb v menu **⋯** a v zozname jazykov |

**N** a **/** nefungujú, kým píšeš do niektorého poľa.

## 16. Na mobile

Medzi stĺpcami prechádzaš potiahnutím do strany. Kartu presunieš tak, že ju podržíš a ťaháš, alebo ju otvor a zmeň **Stav**, čo býva rýchlejšie.

## 17. Desktopová aplikácia

Tá istá aplikácia vo vlastnom okne a s hľadaním práce v sebe. Netreba terminál ani prehliadač.

**Windows** (bežné počítače aj tie s procesorom ARM): stiahni si z [poslednej verzie](https://github.com/Fedik-True/applyboard/releases/latest) súbor `applyboard-windows-setup.exe` a spusti ho. Je to jeden súbor pre oba druhy a správnu verziu nainštaluje sám. Inštalátor nie je podpísaný plateným certifikátom, takže Windows môže upozorniť na neznámeho vydavateľa: klikni na **Ďalšie informácie → Napriek tomu spustiť**, ale iba ak máš súbor od niekoho, komu veríš. Potom spúšťaj applyboard z plochy alebo z ponuky Štart. Odinštaluješ ho cez **Nastavenia → Aplikácie**.

**Linux** (64-bitový Intel a AMD): súbor `applyboard-linux-x86_64.AppImage` z [poslednej verzie](https://github.com/Fedik-True/applyboard/releases/latest) je celá aplikácia a neinštaluje sa. Raz mu povoľ spustenie a potom ho otváraj dvojklikom:

```bash
chmod +x applyboard-linux-x86_64.AppImage
```

**Aktualizácie.** Keď vyjde nová verzia, hore sa do desiatich minút objaví červené tlačidlo **Aktualizovať**. Po kliknutí sa verzia stiahne, aplikácia sa zavrie a sama sa otvorí už nová. Počas sťahovania môžeš ďalej pracovať. Ak máš pri jeho dokončení otvorený formulár alebo beží hľadanie práce, aplikácia počká, kým formulár zavrieš alebo hľadanie skončí. Karty, účet aj nastavenia zostanú. Bez kliknutia sa nesťahuje nič. Ak sa sťahovanie nepodarí, beží ďalej pôvodná verzia a tlačidlo môžeš skúsiť znova. Číslo verzie je úplne dole na stránke.

**Dobré vedieť**

- Desktopová aplikácia má vlastnú nástenku, oddelenú od tej v prehliadači. Spojí ich účet alebo záloha.
- Ak máš staršiu verziu, v ktorej sa tlačidlo **Aktualizovať** nikdy neobjaví, napríklad 1.0.0, raz cez ňu ručne nainštaluj [poslednú](https://github.com/Fedik-True/applyboard/releases/latest).
- Aktualizácie prichádzajú z projektu na GitHube. Kto doň môže nahrávať, rozhoduje o tom, čo sa ti nainštaluje.
- Na Linuxe musí byť súbor AppImage v priečinku, do ktorého môžeš zapisovať, inak sa nahradiť nedá.
- Odkazy na inzeráty sa otvárajú v tvojom bežnom prehliadači.
- Ak zatvoríš okno s rozpísaným formulárom, aplikácia sa najprv opýta. Druhé zatvorenie text zahodí.
- Po zatvorení okna aplikácia ešte najviac tri sekundy dokončuje odosielanie posledných zmien do účtu.

## 18. Účet: rovnaké karty všade

Účet nie je povinný. S ním sú tvoje karty aj to, čo hľadáš, rovnaké na každom počítači, kde sa prihlásiš, aj na verejnej stránke. Každý má vlastný účet a vidí iba svoje karty. Medzi účtami sa nezdieľa nič, ani keď dvaja ľudia používajú ten istý počítač.

![Vytvorenie účtu](screenshots/account-sk.png)

**Vytvorenie.** Klikni na postavičku a potom na **Vytvoriť účet**. Treba e-mail, heslo aspoň s 10 znakmi a pozývací kód od správcu aplikácie. Kód platí raz a 14 dní. Žiadny potvrdzovací e-mail nepríde, účet funguje hneď.

**Karty z obdobia pred účtom.** Ak sú v zariadení tvoje vlastné karty, aplikácia ponúkne, že ich pridá do účtu. **Nechať zvlášť** ich nechá tam, kde boli, a uvidíš ich znova po odhlásení. Ukážky sa do účtu nikdy nepridajú.

**Ako sa to zosúlaďuje**

- Zmena sa hneď uloží v zariadení a o chvíľu odíde do účtu. Zmeny z ostatných zariadení prichádzajú samé, kým je aplikácia otvorená.
- Bez pripojenia všetko funguje ako zvyčajne. Zmeny počkajú v zariadení a odošlú sa neskôr.
- Ak tú istú kartu zmeníš na dvoch počítačoch, zostanú obe zmeny: nová poznámka odtiaľ a nový dátum odinakiaľ sa spoja. Iba keď na oboch miestach prepíšeš to isté pole, vyhrá jedna z nich.
- Karta, ktorú na jednom počítači upravíš a na druhom vymažeš, zostane, aby sa úprava nestratila.

Po kliknutí na postavičku vidíš, či je všetko uložené, a môžeš použiť **Synchronizovať teraz**.

**Zmena hesla:** postavička → **Zmeniť heslo**.

**Zabudnuté heslo.** Aplikácia neposiela e-maily. Vypýtaj si od správcu kód vytvorený pre tvoju adresu a v prihlasovacom okne zvoľ **Zabudnuté heslo**. Karty zostanú.

**Odhlásenie** odstráni karty účtu z tohto zariadenia, preto sa odhlás na počítači, ktorý nie je tvoj. V účte zostanú. Ak niektoré zmeny ešte neodišli, aplikácia na to najprv upozorní.

**Zmazanie účtu** odstráni účet aj všetky jeho karty zo servera a nedá sa vrátiť. Ak si ich chceš nechať, najprv exportuj zálohu.

**Ak aplikáciu spravuješ pre ostatných:** ako vytvoriť pozývacie kódy, je v [accounts.md](accounts.md) (po anglicky).

## 19. Kde sú tvoje dáta

**Bez účtu** iba v tomto zariadení, v prehliadači alebo desktopovej aplikácii, ktorú práve používaš. Nástenka sa nikam neposiela.

**S účtom** v tvojich zariadeniach a v databáze aplikácie v EÚ (Supabase, Frankfurt). Spojenie je šifrované a ostatní používatelia sa k tvojim kartám nedostanú. Správca aplikácie však databázu čítať môže, ako pri každej takejto službe, preto si do poznámok nepíš heslá.

**Hľadanie práce**, ak ho spustíš, posiela hľadané slová na pracovné portály a to, čo hľadáš, spolu s inzerátmi do AI, ktorú si zvolíš (Anthropic, Google alebo OpenAI). Tvoje karty sa neposielajú. Či sa takéto texty môžu použiť na zlepšovanie modelov, závisí od nastavenia tvojho účtu v danej službe; najmä pri bezplatných účtoch sa to oplatí pozrieť.

**Kontrola aktualizácií** v desktopovej aplikácii sa pýta GitHubu na najnovšiu verziu. Nič o tebe ani o kartách neposiela.

Bez účtu to znamená aj toto:

- Každá adresa má vlastnú nástenku: čo pridáš na `localhost`, nie je na verejnej stránke, a naopak. Prenesieš to zálohou.
- Iný prehliadač alebo počítač má vlastnú nástenku a začína znova s ukážkami.
- Vymazanie údajov stránky vymaže aj nástenku, rovnako ako zatvorenie súkromného okna. S účtom ju vráti nové prihlásenie.
- Dve karty v tom istom prehliadači zostávajú zosúladené.

## 20. Keď sa niečo pokazí

| Čo vidíš | Čo s tým |
| --- | --- |
| **Zmeny sa neukladajú** | Úložisko prehliadača je plné alebo zablokované. Skôr než stránku zavrieš, exportuj zálohu. Potom uvoľni miesto alebo odíď zo súkromného režimu. |
| **Uloženú nástenku sa nepodarilo prečítať** | Klikni na **Stiahnuť starú kópiu** a súbor si odlož. Potom importuj poslednú zálohu. |
| **Niečo sa pokazilo** | Klikni na **Načítať znova**. Nástenka sa ukladá po každej zmene. |
| Hláška pod **Vyhľadať prácu** | Povie, čo chýba: program AI nie je nainštalovaný alebo prihlásený, účet dosiahol limit, alebo sa nenašlo miesto. Vyplnené údaje zostávajú uložené, takže to stačí skúsiť znova cez **Obnoviť ponuky**. |
| **Vyhľadať prácu** vôbec nevidno | Si na verejnej stránke. Hľadanie funguje iba v desktopovej aplikácii alebo v projekte spustenom na tvojom počítači. |
| AI **nie je prihlásená tvojím účtom** | Jej program je prihlásený kľúčom API alebo cez cloudový projekt, kde sa platí za použitie. Klikni pri hláške na **Pripojiť** a prihlás sa vlastným účtom. |
| Účet dosiahol limit | Počkaj na jeho obnovenie alebo vo **Vyhľadať prácu** zvoľ inú AI. |
| **Aktualizovať** nefunguje | Skontroluj pripojenie a skús to znova. Ak to nepomôže, stiahni novú verziu ručne a nainštaluj ju cez starú; karty zostanú. |
| Terminál sa nepodarilo otvoriť | Otvor ho, vlož doň príkaz z okna a stlač Enter. |
| Server nie je dostupný | Nie je pripojenie alebo databáza spí: bezplatná sa asi po týždni bez používania pozastaví a správca ju musí zobudiť. Karty sú zatiaľ v bezpečí v tomto zariadení. |
| Prihlásenie vypršalo | Odhlás sa a prihlás znova. Karty v účte zostávajú. |
| Pozývací kód neplatí | Už bol použitý, je starší ako 14 dní alebo je pre inú adresu. Vypýtaj si nový. |
| Hláška pri importe | Povie, čo je zle a pri ktorej prihláške. Tvoja nástenka sa nezmenila. |

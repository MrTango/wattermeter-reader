// Texts in English, German and Romanian, and numbers and dates in the same language.

const en = {
  lens: "Change lens", lensNumber: "Lens {n} of {count}",
  sharp: "Hold the phone about 20 cm away and zoom in. Tap the picture to focus.", nativeCamera: "Camera app",
  scanFirst: "Take a photo of the number row. The app fills in the meter, and you only correct what is wrong.",
  setupTitle: "New meter", setupReading: "Looking for the numbers and the comma… This can take up to half a minute.",
  setupGood: "Compare the numbers and the comma with the photo, then save.",
  setupComma: "Please check where the comma is. The red digits come after it.",
  setupNotFound: "The row of numbers was not clearly found. Please check the number of digits and every digit, or take the photo again closer.",
  total: "Number of digits", after: "After the comma", meters: "Meters", messageTab: "Message", saved: "Saved",
  title: "Water meter", read: "Read meter", message: "Monthly message", settings: "Settings", back: "Back",
  welcome: "Read your water meters with the camera",
  welcomeText: "Take a photo, check the number, and send the monthly consumption with WhatsApp. Photos and readings stay on this phone.",
  addMeter: "Add meter", editMeter: "Edit meter", area: "Area", areas: "Kitchen, Bathroom, Toilet", kind: "Water", cold: "Cold water", warm: "Warm water", kindUnknown: "Please choose",
  number: "Meter number (optional)", digits: "Digits before the comma", decimals: "Digits after the comma (red)",
  digitsHint: "Count every number wheel, zeros included. Leave out the small round dials.",
  save: "Save", cancel: "Cancel", remove: "Delete", removeMeter: "Delete meter",
  stats: "Statistics", noStats: "Statistics need two readings of a meter on different days.", allAreas: "All areas", period: "Period",
  lastMonths: "{n} months", sum: "Total", average: "Average per month", fullMonths: "Full months: {n}", noFullMonth: "No full month yet",
  asTable: "Show as table", kindMissing: "Water", kept: "Readings are kept for 2 years and photos for 3 months.",
  edit: "Edit", editReading: "Edit reading", removeReading: "Delete reading", picture: "Photo of the meter", photoGone: "The photo was removed, as photos are kept for {n} months.",
  removeMeterAsk: "Delete this meter and all its readings?", removeReadingAsk: "Delete this reading?",
  noReadings: "No readings yet", since: "since {date}",
  frame: "Fit the whole row of numbers into the frame", photo: "Take photo", gallery: "Choose photo",
  manual: "Type it in", light: "Light", zoom: "Zoom", rotate: "Rotate", use: "Read this",
  adjust: "Drag and zoom until the row of numbers fills the frame",
  noCamera: "The camera is not available. Allow it in the browser settings, or choose a photo.",
  reading: "Reading the numbers…", checkTitle: "Check the reading",
  good: "Compare the numbers with the photo, then save.",
  unsure: "Please check the highlighted digits.",
  setupRed: "The photo shows {red} red digits, but the comma is set to {after}. Please check it before you save.",
  wrongCount: "This photo does not clearly show exactly {count} digits, so it was not used. Take it again with the whole row in the frame, or type the number in.",
  wrongRed: "This photo shows {red} red digits, but this meter has {after} after the comma, so it was not used. Take it again with the whole row in the frame, or check the meter's settings.",
  noRed: "The red digits are not clear in this photo, so the comma could not be checked and it was not used. Take it again with the whole row in the frame and more light, or type the number in.",
  failed: "Reading did not work. Please type in the number.",
  type: "Type in the number on the meter.", again: "Take again", date: "Date",
  previous: "Previous: {value} on {date}", usedSince: "Used since then: {value}",
  lower: "This is lower than the previous reading.", replaced: "The meter was replaced, start again from here",
  higher: "This is higher than the later reading of {date}.",
  unusual: "This is far more than usual. Is every digit right?",
  digit: "Digit {n}", comma: ",", months: "Consumption per month", history: "Readings",
  estimate: "Spread by day between the readings. Pale months are not complete.",
  newMeter: "new meter", month: "Month", consumption: "Consumption", incomplete: "incomplete",
  forWhom: "WhatsApp number (optional)", forWhomHint: "With country code, for example +49 170 1234567. Without it, you choose the chat in WhatsApp.",
  badNumber: "Please enter the number with its country code, for example +49.",
  messageLanguage: "Language of the message", likeApp: "Same as the app",
  from: "Compare with", text: "Message", open: "Open in WhatsApp", share: "Share with photos", copy: "Copy text", copied: "Copied",
  needTwo: "The consumption needs two readings of a meter. The message has only the reading so far.",
  nothing: "Take a reading first.",
  language: "Language", auto: "Automatic", data: "Your data",
  dataText: "Everything is stored only on this phone. Uninstalling the app or clearing the browser data deletes it, so save a backup now and then. Photos are removed after 3 months and readings after 2 years.",
  export: "Save backup", import: "Load backup", imported: "{n} readings loaded", badBackup: "This file is not a backup of this app.",
  saveFailed: "Saving did not work: {error}", licences: "Open source licences",
};

const de = {
  lens: "Linse wechseln", lensNumber: "Linse {n} von {count}",
  sharp: "Das Handy etwa 20 cm entfernt halten und zoomen. Zum Scharfstellen auf das Bild tippen.", nativeCamera: "Kamera-App",
  scanFirst: "Fotografiere die Zahlenreihe. Die App füllt den Zähler aus, und du korrigierst nur, was nicht stimmt.",
  setupTitle: "Neuer Zähler", setupReading: "Zahlen und Komma werden gesucht… Das kann bis zu einer halben Minute dauern.",
  setupGood: "Bitte Zahlen und Komma mit dem Foto vergleichen und speichern.",
  setupComma: "Bitte prüfen, wo das Komma steht. Die roten Ziffern kommen danach.",
  setupNotFound: "Die Zahlenreihe wurde nicht eindeutig gefunden. Bitte die Anzahl der Stellen und alle Ziffern prüfen oder das Foto näher wiederholen.",
  total: "Anzahl der Stellen", after: "Nach dem Komma", meters: "Zähler", messageTab: "Nachricht", saved: "Gespeichert",
  title: "Wasserzähler", read: "Zähler ablesen", message: "Monatsnachricht", settings: "Einstellungen", back: "Zurück",
  welcome: "Wasserzähler mit der Kamera ablesen",
  welcomeText: "Foto machen, Zahl prüfen und den Monatsverbrauch per WhatsApp senden. Fotos und Zählerstände bleiben auf diesem Handy.",
  addMeter: "Zähler hinzufügen", editMeter: "Zähler bearbeiten", area: "Bereich", areas: "Küche, Bad, WC", kind: "Wasser", cold: "Kaltwasser", warm: "Warmwasser", kindUnknown: "Bitte wählen",
  number: "Zählernummer (optional)", digits: "Stellen vor dem Komma", decimals: "Stellen nach dem Komma (rot)",
  digitsHint: "Alle Zahlenrollen zählen, auch Nullen. Die kleinen runden Zeiger nicht mitzählen.",
  save: "Speichern", cancel: "Abbrechen", remove: "Löschen", removeMeter: "Zähler löschen",
  stats: "Statistik", noStats: "Für die Statistik braucht ein Zähler zwei Zählerstände von verschiedenen Tagen.", allAreas: "Alle Bereiche", period: "Zeitraum",
  lastMonths: "{n} Monate", sum: "Summe", average: "Durchschnitt pro Monat", fullMonths: "Volle Monate: {n}", noFullMonth: "Noch kein voller Monat",
  asTable: "Als Tabelle zeigen", kindMissing: "Wasser", kept: "Zählerstände werden 2 Jahre aufbewahrt, Fotos 3 Monate.",
  edit: "Bearbeiten", editReading: "Zählerstand bearbeiten", removeReading: "Zählerstand löschen", picture: "Foto vom Zähler", photoGone: "Das Foto wurde entfernt, weil Fotos nur {n} Monate aufbewahrt werden.",
  removeMeterAsk: "Diesen Zähler mit allen Zählerständen löschen?", removeReadingAsk: "Diesen Zählerstand löschen?",
  noReadings: "Noch kein Zählerstand", since: "seit {date}",
  frame: "Die ganze Zahlenreihe in den Rahmen bringen", photo: "Foto machen", gallery: "Foto auswählen",
  manual: "Eintippen", light: "Licht", zoom: "Zoom", rotate: "Drehen", use: "Ablesen",
  adjust: "Ziehen und zoomen, bis die Zahlenreihe den Rahmen füllt",
  noCamera: "Die Kamera ist nicht verfügbar. Bitte in den Browser-Einstellungen erlauben oder ein Foto auswählen.",
  reading: "Zahlen werden gelesen…", checkTitle: "Zählerstand prüfen",
  good: "Bitte mit dem Foto vergleichen und speichern.",
  unsure: "Bitte die markierten Ziffern prüfen.",
  setupRed: "Das Foto zeigt {red} rote Ziffern, aber das Komma ist auf {after} gestellt. Bitte vor dem Speichern prüfen.",
  wrongCount: "Das Foto zeigt nicht eindeutig genau {count} Stellen und wurde deshalb nicht übernommen. Bitte mit der ganzen Zahlenreihe im Rahmen wiederholen oder die Zahl eintippen.",
  wrongRed: "Das Foto zeigt {red} rote Ziffern, dieser Zähler hat aber {after} nach dem Komma. Es wurde deshalb nicht übernommen. Bitte mit der ganzen Zahlenreihe im Rahmen wiederholen oder die Einstellung des Zählers prüfen.",
  noRed: "Die roten Ziffern sind auf dem Foto nicht eindeutig. Das Komma konnte nicht geprüft werden, deshalb wurde es nicht übernommen. Bitte mit der ganzen Zahlenreihe im Rahmen und mehr Licht wiederholen oder die Zahl eintippen.",
  failed: "Das Ablesen hat nicht geklappt. Bitte die Zahl eintippen.",
  type: "Bitte die Zahl vom Zähler eintippen.", again: "Neues Foto", date: "Datum",
  previous: "Vorher: {value} am {date}", usedSince: "Verbrauch seitdem: {value}",
  lower: "Das ist weniger als beim letzten Zählerstand.", replaced: "Der Zähler wurde getauscht, ab hier neu beginnen",
  higher: "Das ist mehr als beim späteren Zählerstand vom {date}.",
  unusual: "Das ist viel mehr als sonst. Stimmen alle Ziffern?",
  digit: "Ziffer {n}", comma: ",", months: "Verbrauch pro Monat", history: "Zählerstände",
  estimate: "Zwischen den Ablesungen auf die Tage verteilt. Blasse Monate sind nicht vollständig.",
  newMeter: "neuer Zähler", month: "Monat", consumption: "Verbrauch", incomplete: "unvollständig",
  forWhom: "WhatsApp-Nummer (optional)", forWhomHint: "Mit Ländervorwahl, zum Beispiel +49 170 1234567. Ohne Nummer wählst du den Chat in WhatsApp.",
  badNumber: "Bitte die Nummer mit Ländervorwahl eingeben, zum Beispiel +49.",
  messageLanguage: "Sprache der Nachricht", likeApp: "Wie die App",
  from: "Vergleichen mit", text: "Nachricht", open: "In WhatsApp öffnen", share: "Mit Fotos teilen", copy: "Text kopieren", copied: "Kopiert",
  needTwo: "Für den Verbrauch braucht ein Zähler zwei Zählerstände. Bis dahin enthält die Nachricht nur den Zählerstand.",
  nothing: "Bitte zuerst einen Zähler ablesen.",
  language: "Sprache", auto: "Automatisch", data: "Deine Daten",
  dataText: "Alles ist nur auf diesem Handy gespeichert. Beim Deinstallieren der App oder Löschen der Browserdaten geht es verloren. Speichere also ab und zu eine Sicherung. Fotos werden nach 3 Monaten entfernt, Zählerstände nach 2 Jahren.",
  export: "Sicherung speichern", import: "Sicherung laden", imported: "{n} Zählerstände geladen", badBackup: "Diese Datei ist keine Sicherung dieser App.",
  saveFailed: "Speichern hat nicht geklappt: {error}", licences: "Open-Source-Lizenzen",
};

const ro = {
  lens: "Schimbă obiectivul", lensNumber: "Obiectivul {n} din {count}",
  sharp: "Ține telefonul la aproximativ 20 cm și mărește imaginea. Atinge imaginea pentru focalizare.", nativeCamera: "Aplicația Cameră",
  scanFirst: "Fotografiază rândul de cifre. Aplicația completează datele contorului, iar tu corectezi doar ce nu este bine.",
  setupTitle: "Contor nou", setupReading: "Se caută cifrele și virgula… Poate dura până la jumătate de minut.",
  setupGood: "Compară cifrele și virgula cu fotografia, apoi salvează.",
  setupComma: "Verifică unde este virgula. Cifrele roșii sunt după ea.",
  setupNotFound: "Rândul de cifre nu a fost găsit clar. Verifică numărul de cifre și fiecare cifră sau fă din nou fotografia, mai de aproape.",
  total: "Număr de cifre", after: "După virgulă", meters: "Contoare", messageTab: "Mesaj", saved: "Salvat",
  title: "Contor de apă", read: "Citește contorul", message: "Mesaj lunar", settings: "Setări", back: "Înapoi",
  welcome: "Citește contoarele de apă cu camera",
  welcomeText: "Fă o fotografie, verifică numărul și trimite consumul lunar pe WhatsApp. Fotografiile și citirile rămân pe acest telefon.",
  addMeter: "Adaugă contor", editMeter: "Modifică contorul", area: "Zonă", areas: "Bucătărie, Baie, WC", kind: "Apă", cold: "Apă rece", warm: "Apă caldă", kindUnknown: "Alege",
  number: "Seria contorului (opțional)", digits: "Cifre înainte de virgulă", decimals: "Cifre după virgulă (roșii)",
  digitsHint: "Numără toate rolele cu cifre, inclusiv zerourile. Nu număra cadranele mici, rotunde.",
  save: "Salvează", cancel: "Anulează", remove: "Șterge", removeMeter: "Șterge contorul",
  stats: "Statistici", noStats: "Pentru statistici sunt necesare două citiri ale unui contor, din zile diferite.", allAreas: "Toate zonele", period: "Perioada",
  lastMonths: "{n} luni", sum: "Total", average: "Media pe lună", fullMonths: "Luni complete: {n}", noFullMonth: "Încă nicio lună completă",
  asTable: "Arată ca tabel", kindMissing: "Apă", kept: "Citirile se păstrează 2 ani, iar fotografiile 3 luni.",
  edit: "Modifică", editReading: "Modifică citirea", removeReading: "Șterge citirea", picture: "Fotografia contorului", photoGone: "Fotografia a fost ștearsă, deoarece fotografiile se păstrează {n} luni.",
  removeMeterAsk: "Ștergi acest contor și toate citirile lui?", removeReadingAsk: "Ștergi această citire?",
  noReadings: "Nicio citire încă", since: "din {date}",
  frame: "Încadrează tot rândul de cifre în chenar", photo: "Fă o fotografie", gallery: "Alege o fotografie",
  manual: "Scrie numărul", light: "Lumină", zoom: "Zoom", rotate: "Rotește", use: "Citește",
  adjust: "Trage și mărește până când rândul de cifre umple chenarul",
  noCamera: "Camera nu este disponibilă. Permite accesul în setările browserului sau alege o fotografie.",
  reading: "Se citesc cifrele…", checkTitle: "Verifică citirea",
  good: "Compară cifrele cu fotografia, apoi salvează.",
  unsure: "Verifică cifrele evidențiate.",
  setupRed: "Cifre roșii în fotografie: {red}, dar cifre setate după virgulă: {after}. Verifică înainte de a salva.",
  wrongCount: "Fotografia nu arată clar un rând complet (cifre așteptate: {count}), așa că nu a fost folosită. Fă altă fotografie cu tot rândul în cadru sau scrie numărul.",
  wrongRed: "Cifre roșii în fotografie: {red}, dar contorul are după virgulă: {after}. Fotografia nu a fost folosită. Fă alta cu tot rândul în cadru sau verifică setările contorului.",
  noRed: "Cifrele roșii nu se văd clar și virgula nu a putut fi verificată, așa că fotografia nu a fost folosită. Fă altă fotografie cu tot rândul în cadru și mai multă lumină sau scrie numărul.",
  failed: "Citirea nu a reușit. Scrie numărul.",
  type: "Scrie numărul de pe contor.", again: "Altă fotografie", date: "Data",
  previous: "Anterior: {value} la {date}", usedSince: "Consum de atunci: {value}",
  lower: "Valoarea este mai mică decât la citirea anterioară.", replaced: "Contorul a fost înlocuit, începe din nou de aici",
  higher: "Valoarea este mai mare decât la citirea ulterioară din {date}.",
  unusual: "Este mult mai mult decât de obicei. Sunt corecte toate cifrele?",
  digit: "Cifra {n}", comma: ",", months: "Consum pe luni", history: "Citiri",
  estimate: "Împărțit pe zile între citiri. Lunile deschise la culoare nu sunt complete.",
  newMeter: "contor nou", month: "Luna", consumption: "Consum", incomplete: "incomplet",
  forWhom: "Număr de WhatsApp (opțional)", forWhomHint: "Cu prefixul țării, de exemplu +40 712 345 678. Fără număr, alegi conversația în WhatsApp.",
  badNumber: "Scrie numărul cu prefixul țării, de exemplu +40.",
  messageLanguage: "Limba mesajului", likeApp: "La fel ca aplicația",
  from: "Compară cu", text: "Mesaj", open: "Deschide în WhatsApp", share: "Trimite cu fotografii", copy: "Copiază textul", copied: "Copiat",
  needTwo: "Pentru consum sunt necesare două citiri ale contorului. Până atunci, mesajul conține doar citirea.",
  nothing: "Citește mai întâi un contor.",
  language: "Limba", auto: "Automat", data: "Datele tale",
  dataText: "Totul este salvat doar pe acest telefon. Dacă dezinstalezi aplicația sau ștergi datele browserului, se pierde, așa că salvează din când în când o copie. Fotografiile se șterg după 3 luni, iar citirile după 2 ani.",
  export: "Salvează o copie", import: "Încarcă o copie", imported: "Citiri încărcate: {n}", badBackup: "Acest fișier nu este o copie de rezervă a aplicației.",
  saveFailed: "Salvarea nu a reușit: {error}", licences: "Licențe open source",
};

export const texts = { en, de, ro };
let language = "en";

export function setLanguage(choice, preferred = navigator.languages) {
  language = texts[choice] ? choice
    : preferred.map((l) => l.slice(0, 2)).find((l) => texts[l]) ?? "en";
  return language;
}

export const t = (key, values = {}) =>
  texts[language][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

const LOCALES = { de: "de-DE", en: "en-GB", ro: "ro-RO" };
export const formatDate = (at, lang = language) =>
  new Date(at).toLocaleDateString(LOCALES[lang], { day: "2-digit", month: "2-digit", year: "numeric" });
export const formatMonth = (year, month, style = "short") =>
  new Date(year, month, 1).toLocaleDateString(LOCALES[language], { month: style, year: style === "long" ? "numeric" : undefined });
export const formatVolume = (value, decimals, lang = language) =>
  `${value.toLocaleString(LOCALES[lang], { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} m³`;

// The message can be in another language than the app, for whoever gets it
const messages = {
  de: { title: "Wasserzählerstand", cold: "Kaltwasser", warm: "Warmwasser", number: "Nr.", now: "Aktuell", before: "Vorher", used: "Verbrauch",
    days: (n) => (n === 1 ? "an 1 Tag" : `in ${n} Tagen`) },
  en: { title: "Water meter reading", cold: "Cold water", warm: "Warm water", number: "No.", now: "Current", before: "Previous", used: "Consumption",
    days: (n) => (n === 1 ? "in 1 day" : `in ${n} days`) },
  // 2 to 19 zile, but 20 de zile, and again 101 to 119 zile
  ro: { title: "Index contor apă", cold: "Apă rece", warm: "Apă caldă", number: "Nr.", now: "Actual", before: "Anterior", used: "Consum",
    days: (n) => (n === 1 ? "într-o zi" : n === 0 || (n % 100 > 0 && n % 100 < 20) ? `în ${n} zile` : `în ${n} de zile`) },
};
export const languages = [["de", "Deutsch"], ["en", "English"], ["ro", "Română"]];

/** Return the language of the message, that of the app unless one is chosen, and its words. */
export function messageWords(choice) {
  const lang = messages[choice] ? choice : language;
  return { lang, words: messages[lang] };
}

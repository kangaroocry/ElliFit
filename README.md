# ElliFit 1.9.0

ElliFit wertet monochromatische Ellipsometrie auf dem eigenen Rechner aus. Die globale Suche bestimmt einen oder zwei freie Schichtparameter aus Δ und Ψ. Aus einer ausgewählten X/Y-Lösung lassen sich anschließend drei bis sechs Parameter gemeinsam lokal fitten. Schichtmodelle, Materialien und Messauswahl sind in der Browseroberfläche zugänglich.

**[ElliFit 1.9.0 als ZIP herunterladen](https://github.com/kangaroocry/ElliFit/releases/download/v1.9.0/ElliFit_1.9.0.zip)** · [Materialwerte und Schichtvorlagen](MATERIALIEN.md) · [Änderungen gegenüber 1.1](AENDERUNGEN_1.2.md) · [Prüfprotokoll](PRUEFPROTOKOLL.md)

## Start unter Windows

Das ZIP **vollständig in einen neuen beschreibbaren Ordner entpacken**, etwa unter Dokumente. Eine vorhandene ältere Version zunächst behalten; eigene Modell-, Material- und Sitzungsdateien können übernommen werden.

**`Start_Windows.bat` doppelklicken.** Ab 1.3.2 gibt es einen gemeinsamen Windows-Starter, auch für WinPython. Er bevorzugt ein funktionierendes **Python 3.11 oder neuer in 64 Bit aus dem Benutzer-PATH** und verwendet andernfalls den Python-Launcher `py -3`. Geprüft wird der tatsächliche Interpreter; ein Microsoft-Store-Verweis allein genügt nicht.

Bei WinPython den Ordner mit `python.exe` in den Benutzer-PATH aufnehmen, zum Beispiel `C:\Programme_portable\WinPython\WPy64-31290\python`, und dort vor `Microsoft\WindowsApps` anordnen. `where.exe python` und `python --version` in einer neu über das Startmenü geöffneten Eingabeaufforderung prüfen. Die Python-/WinPython-Installation muss auch später vorhanden bleiben.

Der Starter erstellt **`.venv` im ElliFit-Ordner** und installiert Pakete nur dort. Python selbst und der System-PATH werden dabei nicht verändert. Adminrechte sind bei beschreibbarem Programmordner und erlaubter Programmausführung nicht erforderlich. Der separate `Start_WinPython.bat` und die feste WinPython-Pfadsuche entfallen. Eine frühere `.venv-winpython` wird nicht automatisch umgebaut oder kopiert; beim ersten Start im neuen Ordner werden die Pakete einmal neu eingerichtet.

Beim ersten Start benötigt der Starter Internet für die Python-Pakete. Der Browser öffnet sich erst, wenn der Server tatsächlich lauscht, und nach einer zusätzlichen Sekunde bei `http://127.0.0.1:8765`. Langsame Bibliotheksimporte lösen keinen vorzeitigen Seitenaufruf mehr aus. Bei beendetem oder fehlgeschlagenem Start wird kein Browseraufruf nachgeholt. Das Konsolenfenster offen lassen; mit `Strg+C` beenden. Bei Fehlern die Ausgabe im Konsolenfenster beachten. Eine beschädigte private Umgebung kann umbenannt und vom Starter neu erstellt werden.

**Updates und Browser-Cache:** Ab 1.2.2 werden HTML und Oberflächendateien nicht dauerhaft im Browser zwischengespeichert. JavaScript und CSS erhalten zusätzlich Dateiadressen mit Version und Inhaltskennung; beim normalen Start öffnet sich eine URL mit Versionsangabe. So werden alte Oberflächendateien bei einem Update nicht mit dem neuen Rechenkern kombiniert. Eine zusätzliche Versionsprüfung meldet Abweichungen verständlich. Die Konsole nennt Version und Programmordner. Ist der Port belegt, wird ausdrücklich angezeigt, dass die neue Version nicht gestartet wurde.

In 1.2.0/1.2.1 konnten trotz neuer Versionsnummer in der Seite noch ältere JavaScript-Dateien aus dem Cache geladen werden. Das konnte graue Ergebniszeilen, fehlende 1D-Farben und fehlende fix/X/Y-Auswahlfelder verursachen. In diesem Fall half das Löschen der Browserdaten für die lokale Seite; ein damit wieder funktionierendes 1.2.1 kann weiterverwendet werden.

Nach der Erstinstallation läuft ElliFit offline. Plotly-JavaScript wird lokal ausgeliefert; es gibt keinen CDN-Zugriff. Messdaten werden nicht an GitHub oder andere Dienste gesendet. Die Anwendung besteht aus **Python und JavaScript mit Startdateien, nicht aus einer kompilierten EXE**.

**Windows 7 wird nicht unterstützt.** Das vorhandene WinPython 3.12 setzt eine neuere Windows-Version voraus. Die Version wurde unter Linux numerisch und im Chromium-Browser geprüft; ein tatsächlicher Windows-/WinPython-Lauf wurde hier nicht durchgeführt.

Bei belegtem Port beispielsweise:

```bat
Start_Windows.bat --port 8766
```

Unter Linux/macOS `sh start.sh`; alternativ eine virtuelle Umgebung anlegen, `pip install -r requirements.txt` und `python launch.py` ausführen. `--no-browser` unterdrückt das automatische Öffnen des Browsers. `--models "C:\Pfad\Modelle"` und `--materials "C:\Pfad\Materialien"` ändern die Bibliotheksordner; diese lassen sich auch in der Oberfläche wechseln.

## Arbeitsablauf

1. Unter **Messdaten und Schichtmodell** die Messdatei öffnen und Messungen auswählen. Die leere Startsitzung lässt sich über **Referenz laden** mit einer synthetischen Probe ausprobieren. Neben der Messliste zeigt jede Schicht ihre Werte und die freien Parameter. Eine Schicht aufklappen, um X, Y, Suchgrenzen, Raster oder Material zu ändern.
2. Für wiederkehrende Messungen eine **Auswertevorlage** speichern oder wählen. Sie enthält Schichtmodell, freie Parameter, Suchgrenzen, Fitkriterium und Unsicherheitseinstellungen. Die Messauswahl bleibt beim Laden erhalten. Eigene Vorlagen liegen im Ordner `recipes` oder im über `ELLIFIT_RECIPES` gesetzten Verzeichnis. Eine Sitzung speichert zusätzlich die Messungen und ihre Auswahl.
3. **Fit starten** wechselt nach der Berechnung zu **Modellfit und Lösungen**. Oben steht der Befund der globalen Suche mit Datensatz und Fitstatus. Bei einer periodischen Familie stehen Anzahl und Gleichung im Vordergrund. Die aufgeklappten Wiederholungen heißen zum Beispiel 2.1 und 2.2. Nach geänderten Eingaben ist der frühere Fit entsprechend gekennzeichnet. Ein Klick auf eine Familie, eine Wiederholung oder eine Probelösung aktualisiert die Diagramme. Im gleichen Tab lässt sich unter dem Befund eine neue Messdatei öffnen oder ablegen. Nach erfolgreichem Import wechselt ElliFit zu **Messdaten und Schichtmodell**.
4. Mit **Fit zum Vergleich merken** die aktuell dargestellte Auswahl für einen zweiten Fit festhalten. Die Vergleichstabelle nennt Datensatz, Modell, freie Parameter, Kriterium und Periodenfamilie. Der Vergleich bleibt bis zum Schließen der Seite oder bis zum Ersetzen des gemerkten Fits erhalten. **Laborbericht drucken** gibt den dargestellten Stand einschließlich Messwinkeln, ausgewählter Lösung, Fitgüte und Warnungen aus. Im Druckdialog lässt er sich als PDF speichern.

**Mehrere Auswertungen.** Mit **Neue Auswertung** öffnet sich ein weiterer Tab. Jeder Tab hat eigene Messdaten, ein eigenes Schichtmodell sowie eigene Suchgrenzen, Ergebnisse und Ansichten. **Umbenennen** setzt den Namen des aktiven Tabs. ElliFit arbeitet angeforderte Fits nacheinander ab, während du zwischen den Tabs wechseln kannst. Die Tabs gelten für die geöffnete Browser-Sitzung. Über **Sitzung speichern** kannst du Modell, Messungen und Einstellungen eines Tabs als Datei behalten. Die Datei-Bibliotheken für Modelle, Materialien und Vorlagen werden gemeinsam genutzt.

**In Excel oder ein Textdokument kopieren.** Unter **Modellfit und Lösungen** wählst du bei **Kopieren …** entweder **Ausgewählte Lösung** oder **Alle Lösungen**. Mit Strg+V fügst du eine Tabelle mit den festen Schichtwerten, den freien Parametern, ihren Suchgrenzen, den Fitwerten und dem Winkel-RMS ein. Die Tabelle gehört zum angezeigten Fit und enthält Messauswahl und Wellenlänge. Der Text verwendet Tabulatoren als Spaltentrenner und Dezimalkommas.

Bei **Alle Lösungen** werden auch periodische Wiederholungen jenseits der ersten 200 aufgelistet. Analytisch ergänzte Wiederholungen erhalten den Fehlerwert ihrer gleichwertigen Periodenfamilie. Bei mehr als 20 000 Lösungen geben Startwert, Periode, Zählerbereich und Gesamtzahl die periodischen Familien kompakt wieder.

**Zeitreihen und Serien.** Bei einer unklaren ersten Messspalte zeigt ElliFit die ersten Datenzeilen zur Zuordnung. Zeitwerte benötigen eine Zeiteinheit und den festen Einfallswinkel. Verschiedene Zeitpunkte bilden getrennte Messkontexte. Ein gemeinsamer Fit setzt über die gewählte Serie konstante Schichtparameter voraus. Im ausklappbaren Bereich für Messwerte und Residuen lassen sich unabhängige Fits je Zeitpunkt, Messort/Azimut oder Quelldatei starten und als CSV exportieren. Eine Datei-Auswertung übernimmt das Fitkriterium und die Behandlung der Wiederholungen vom angezeigten Fit. Einzelne Messkontexte verwenden ungewichtete Einzelmessungen. Jede ausgegebene Familie nennt ihre Werte und gegebenenfalls ihre Periode. Fehlgeschlagene Gruppen sind einzeln sichtbar und können erneut berechnet werden.

**Zwei freie Parameter.** Unter Diagrammoptionen lassen sich im Konturplot die **Δ- und Ψ-Messlinien** einer ausgewählten Messgruppe einblenden. Die durchgezogene rote und die gestrichelte blaue Linie zeigen jeweils, wo das Modell einen der Messwinkel reproduziert. Unter Diagnosen vergleicht das **Parameterprofil** den Verlauf der tatsächlich minimierten Größe bei festgehaltenem und bei an jedem Stützpunkt neu optimiertem Partner. Mehrere Äste können das Profil bestimmen. Für die Auswertung von Messunsicherheiten gibt es eigene Verfahren.

### Eine X/Y-Lösung mit bis zu vier weiteren Parametern verfeinern

1. Im Tab **Modellfit und Lösungen** die gewünschte X/Y-Lösung auswählen. Bei einer Periodenfamilie die konkrete Wiederholung wählen, zum Beispiel **2.3**.
2. **Mit weiteren Parametern verfeinern …** öffnen. Über **+ Parameter hinzufügen** lassen sich bis zu vier bisher feste Dicken, Brechungsindizes oder Extinktionskoeffizienten freigeben. Für jeden Zusatzparameter stehen der Modellwert als editierbarer Start und ein lokaler Bereich bereit. X und Y starten bei der ausgewählten Lösung und verwenden ihre bisherigen Grenzen.
3. **Gemeinsam lokal fitten** variiert alle drei bis sechs Werte gleichzeitig. Messauswahl, Δ-Konvention, Behandlung von Wiederholungen und Fitkriterium stammen aus dem globalen Fit. **Berechnung abbrechen** behält die Eingaben bei.

**Stabilität prüfen.** Standardmäßig rechnet ElliFit zuerst mit den eingegebenen Startwerten. Danach verschiebt es jeweils einen Startwert in beide zulässigen Richtungen und passt erneut alle Werte gemeinsam an. Sechs freie Parameter ergeben bis zu 13 Starts. Die Verschiebung beträgt höchstens 5 % der Suchbreite und höchstens 2 % des Betrags des Startwerts. Bei kleinen Startwerten verwendet ElliFit für die zweite Grenze mindestens 1 nm für d, 1 für n und 0,05 für k als Bezug. Bei dicken Filmen wird der Schritt bei Bedarf weiter verkleinert, bis sich die komplexe optische Weglänge senkrecht zur Schicht bei allen Messwinkeln um höchstens ein Vierzigstel der Wellenlänge ändert. Am Rand entfallen unzulässige Richtungen. Bei ausgeschalteter Prüfung wird nur der eingegebene Start gerechnet.

**Ergebnis lesen.** Die Tabelle vergleicht den gewählten X/Y-Fit mit dem lokalen Ergebnis. Abweichende manuelle Starts erscheinen in einer eigenen Spalte. ElliFit wählt unter den bestätigten lokalen Minima nach dem eingestellten Fitkriterium. Die Spalte **Spannweite der Fitwerte** zeigt, welche Werte bei ähnlich gutem Winkel-RMS erreicht wurden. Dafür gilt die RMS-Toleranz des Ausgangsfits, standardmäßig 0,01°. Markiert werden Spannweiten über einem Zehntel der größten geprüften Startverschiebung des jeweiligen Parameters, oberhalb einer numerischen Mindestschwelle. **Einzelne Starts ansehen** zeigt zusammengehörige Parameterkombinationen, ihren Winkel-RMS und den gewählten Lauf. Bei unbestimmtem Winkel-RMS entfällt dieser Vergleich.

**Physikalisch einordnen.** Zwei direkt benachbarte, optisch identische Filme lassen sich etwa über ihre Gesamtdicke bestimmen. Ein nahezu perfekter Fit kann dann unterschiedliche Einzeldicken liefern. Bei einer Wellenlänge liefern A verschiedene Einfallswinkel im isotropen Modell höchstens 2A unabhängige Messgrößen. Wiederholungen am selben Winkel verbessern die Abschätzung der Streuung. ElliFit zeigt den numerischen Rang der lokalen Empfindlichkeit und warnt bei Unterbestimmtheit, starker Kopplung oder erreichten Grenzen. Die Spannweiten beschreiben die getesteten Startwerte. Statistische Konfidenzintervalle erfordern eine Auswertung der Messunsicherheit. Weitere Minima außerhalb der untersuchten Umgebung können auch bei übereinstimmenden Starts vorkommen.

**Darstellung und Export.** Die Hauptgrafik zeigt den globalen X/Y-Schnitt bei den dort festen Modellwerten. Im aufklappbaren Δ/Ψ-Vergleich stehen die gestrichelten Kurven für die ursprüngliche X/Y-Lösung und die durchgezogenen für den lokalen Fit. Lokale Ergebnisse heißen **L1**, **L2** usw. und lassen sich bei ihrer Ausgangslösung wieder öffnen. **Ergebnis kopieren**, CSV und Laborbericht enthalten die Parameterwerte, Grenzen, den Winkel-RMS und die Startwertdiagnose. Der JSON-Fitbericht enthält zusätzlich jeden einzelnen Rechenlauf. **Fitwerte übernehmen** trägt alle lokalen Fitwerte in die zugehörigen Schichten ein. Die Übernahme lässt sich rückgängig machen.

**Nahe einer Polarisationsnullstelle.** In der optischen Diagnose stehen die Änderung von Δ und Ψ für +1 nm der gewählten Schicht, die gemessene Wiederholstreuung und der Beitrag der Winkeljustage bei vorhandener Kalibrierangabe. Zusätzlich berechnet ElliFit für den vollständigen Stapel den p-Reflexionsgrad am Messwinkel und das nächste gefundene innere Minimum im Winkelscan. Bei exakt verschwindender p- oder s-Amplitude ist Δ unbestimmt. Für Messwerte bei Ψ = 0° oder 90° verarbeitet die Stokes-Zielfunktion den auswertbaren Polarisationszustand. Ein Winkel-RMS mit unbestimmtem Δ wird als unbestimmt ausgewiesen. Der optische Scan und die lokale 1-nm-Änderung beschreiben Modellvorhersagen.

**Korrektur der Minimumsuche.** Praktisch zusammenfallende Stützstellen werden zusammengeführt. Ein 1D-Kandidat wird gegen die tatsächlich minimierte Zielfunktion an benachbarten Punkten mit zwei Schrittweiten geprüft. Im Regressionstest mit drei Einfallswinkeln bleibt bei 118,005 nm ein bestätigtes Minimum mit Winkel-RMS 0,022716°. Das Prüfprotokoll dokumentiert den Vergleich mit den drei früheren Flankentreffern.

## Auswertung mit ElliFit 1.5.0

**Wiederholungen, Messorte und Azimute.** Über das Stiftsymbol an einer Messzeile lässt sich eine Zuordnung bearbeiten. Unter **Messort und Azimut zuordnen** kann dieselbe Angabe auf die markierten Zeilen angewendet werden. Eine Ortsmessung erhält einen Ortsnamen, eine Azimutmessung einen Probenazimut. 0° und 360° bezeichnen dieselbe Orientierung. Ältere Dateien werden als Wiederholungen ohne Orts-/Azimutangabe geladen. Messdaten-CSV und Sitzung speichern die Zuordnung.

ElliFit bildet Mittelwerte und Wiederholkovarianzen je Einfallswinkel und identischem Messort und Azimut. Vier Drehungen an einem Einfallswinkel zählen im isotropen Modell als ein Einfallswinkel. Der gemeinsame Fit setzt gleiche Schichtparameter über die gewählte Probe voraus. Unter dem Modellvergleich stehen die gemessenen Werte und die vorzeichenbehafteten Residuen von Δ und Ψ nebeneinander. Bei einem freien Parameter lassen sich dort die auf der gewählten Residuentabellenseite vertretenen Messgruppen zusätzlich einzeln fitten. Dafür werden alle ausgewählten Daten der jeweiligen Gruppe im ursprünglichen Suchbereich ungewichtet ausgewertet. Die Ausgabe nennt Fitgüte, konkurrierende Werte und Perioden. Der Fitbericht enthält auch die angeforderten Einzelfits.

**Standardunsicherheit einer Unterlage.** Unter **Suchoptionen und Unsicherheiten → Optionale Kalibrierunsicherheiten** kann für jeden Film mit fester Dicke ein **u(d) in nm** hinterlegt werden. Die Eingabe gehört zum Schichtmodell. Die Unsicherheitsausgabe nennt den Beitrag jeder festen Eingabe zu jedem gefitteten Parameter. Bei einer Winkelunsicherheit, die 0° oder 90° erreicht, zeigt ElliFit die lokale Empfindlichkeit und kennzeichnet die Einschränkung. Ein kombinierter Zahlenwert setzt dann ein zusätzliches Modell für die Winkelverteilung voraus.

**Lösungen vergleichen.** Die Liste nennt gefundene Rasterminima, lokal verfeinerte Rasterminima und angezeigte Familien. **Weitere Lösungen anzeigen** lädt die nächsten 120 Familien in die Ansicht. Im 1D-Raster werden alle erkannten Minima verfeinert. Bei zwei Parametern kann die vollständige lokale Verfeinerung aller erkannten Rasterminima ausdrücklich aktiviert werden. Der Winkel-RMS steht bei abweichendem Fitkriterium neben der tatsächlich minimierten Größe.

Bei einem Einfallswinkel erkennt ElliFit die exakte Periode jeder transparenten, propagierenden Fit-Schicht separat, auch wenn ein anderer Film absorbiert. Große Familien zeigen die ersten 200 Werte und erlauben über **Lösung Nr.** die direkte Auswahl jeder weiteren Wiederholung. Bei mehreren gut passenden Kandidaten schlägt ElliFit gegebenenfalls einen zusätzlichen Messwinkel vor. Auf einem Raster von 45° bis 80° wird für bis zu zwölf Kandidaten der kleinste paarweise Abstand normierter Stokes-Vektoren maximiert. Die zugehörigen Δ-/Ψ-Vorhersagen stehen daneben. Das Gerät muss den vorgeschlagenen Winkel und die Unterschiede auflösen können.

**Fitparameter übernehmen** überträgt ausschließlich die gefitteten Felder. Schichtkennungen erhalten die Zuordnung beim Verschieben. Bei einem Konflikt im Zielfeld erscheint eine Rückfrage. Ein älteres Fitmodell lässt sich separat als neues Dokument öffnen.

## Periodische Gleichungen seit 1.4.3

Periodenfamilien zeigen jetzt schon **im eingeklappten Listeneintrag** eine kompakte Gleichung, zum Beispiel `d[1] ≈ (45,6 + m · 206,8) nm`. Der ganzzahlige Zählerbereich gehört ausdrücklich zum untersuchten Suchbereich. Der Ursprung ist die kleinste zugehörige Dicke in diesem Bereich und bleibt bei Auswahl einer anderen Wiederholung unverändert; er bedeutet keine physikalische Bevorzugung.

Bei zwei periodischen Dicken erhält jede ihren eigenen unabhängigen Zähler `m₁` beziehungsweise `m₂`. Andere gleichzeitig gefittete Parameter, etwa ein innerhalb der Familie konstanter Brechungsindex, stehen daneben beziehungsweise darunter mit ihrer Schichtnummer. Dezimalkomma, eine Nachkommastelle für Dicken und angepasste Auflösung bei kleinen Werten bleiben erhalten; gerechnet wird mit voller Präzision.

Die Zählergrenzen berücksichtigen auch Wiederholungen jenseits der maximal 200 einzeln aufgeführten Wertepaare. Aufklappen zeigt die vollständigen Material-/Schichtbezeichnungen. Jede Wiederholung ist über ihre Nummer auswählbar.

## Änderungen in 1.4.2

- **Ungewichtet fitten ist Standard**, auch bei geeigneter Wiederholkovarianz. Die automatische Gewichtung bleibt ausdrücklich wählbar. Eine gespeicherte Sitzung behält ihre ausdrücklich eingestellte Gewichtung; fehlt diese Einstellung, gilt der neue Standard. Wiederholstreuung ist nur unter passenden Annahmen als Messunsicherheit interpretierbar: gleicher Ort, gleiche Orientierung, stabile Probe und Messgeometrie.
- **„Ausschnitt automatisch nachberechnen“** ist die neue Beschriftung der Zoom-Nachberechnung.
- **Konturplots zoomen nicht mehr per Mausrad**, sowohl in der Winkel-RMS- als auch in der gewichteten Fitgrößenansicht. Rechteck-Zoom und Werkzeugleiste bleiben verfügbar. Andere Plotarten behalten ihre bisherige Mausrad-Bedienung.
- **Nach erfolgreicher globaler Suche springt die Seite automatisch zur Auswertung**, sobald sämtliche Ergebnisansichten fertig gezeichnet und wieder freigegeben sind. Fehler und Abbrüche lösen diesen Sprung nicht aus.
- **„Fit relativ schlecht – Winkel-RMS über 1°“** erscheint bei einem Winkel-RMS des besten Fits über 1°. Wert, Warnschwelle und Aufforderung zur Prüfung sind ausdrücklich genannt. Das ist eine praktische Orientierung, kein statistischer Grenzwert. Die separate Kennzeichnung sehr guter beziehungsweise mehrdeutiger Lösungen bei ≤ 0,1° bleibt erhalten.

Bei der Prüfung des ungewichteten Standards wurde zusätzlich ein vorzeitiger Abbruch lokaler Bootstrap-Anpassungen bei extrem engen Parametergrenzen behoben. Auch dort werden erreichte Grenzen erkannt und beschnittene Intervalle unterdrückt.

## Fit-Zielfunktion und Winkel-RMS seit 1.4.1

**Die Fehlerlandschaft zeigt standardmäßig genau die minimierte Größe.** In 1.4.0 konnte ein korrekt gewichteter Fitpunkt neben dem Minimum der gezeichneten Kurve liegen: Die Suche minimierte die Wiederholkovarianz-gewichtete Abweichung, der Plot zeigte den ungewichteten Winkel-RMS. Das sind unterschiedliche Kriterien. Eine kleinere Ψ-Streuung führt beispielsweise zu stärkerer Gewichtung von Ψ; die Δ/Ψ-Korrelation wird ebenfalls berücksichtigt.

Bei ungewichtetem gemeinsamem Winkelresiduen-Fit bleibt die bisherige RMS-Darstellung erhalten. Bei anderen Kriterien erscheint die Auswahl **„Fehlerlandschaft zeigt“**:

- **Tatsächlich minimierte Fit-Abweichung:** Kurve, Kontur, 3D-Höhe, Talprofil, Minima und Probelösungen verwenden dieselbe Zielfunktion. Dargestellt wird √(Q/K), also die Wurzel der mittleren quadrierten Fitresiduen. Da K konstant und die Wurzel monoton ist, ändert diese Darstellung kein Minimum und keine Rangfolge.
- **Ungewichteter Winkel-RMS (°):** Kontrollansicht der absoluten Winkelabweichung aller Rohwerte, mit dem bisherigen Farbhintergrund. Ein sichtbarer Hinweis erklärt, dass gewichtete beziehungsweise Stokes-/Mittelwert-Minima nicht im Minimum dieser anderen Kurve liegen müssen. Die Anzeigeauswahl ändert weder Fitparameter noch Gewichtung.

| Aktive Suche | Fit-Abweichung | Einheit |
|---|---|---|
| Gemeinsamer ungewichteter Winkelresiduen-Fit | √(Q / 2N), identisch zum Winkel-RMS | Grad |
| Gewichtung mit geeigneten Wiederholkovarianzen | √(Q / 2N), Q = Σ rᵀ C⁻¹ r über alle Rohwerte | dimensionslos |
| Stokes-Fit | √(Q / 3M), Q = Summe der quadrierten Stokes-Vektor-Abstände | dimensionslos |
| Ungewichteter Winkelmittelwertfit | √(Q / 2M) über die verwendeten Winkelmittelwerte | Grad |

N bezeichnet die Anzahl ausgewählter Rohwertpaare, M die Anzahl tatsächlich verwendeter Beobachtungen beziehungsweise Winkelmittelwerte. Bei einer gewichteten Mittelwertauswertung bleibt die gemeinsame GLS-Zielfunktion über die Rohwerte erhalten. Die genauen Definitionen und der Normalisierungsfaktor stehen unter `fit_objective` im JSON-Bericht. Ein kleiner Fitfehler allein bestätigt das Schichtmodell nicht.

**Farben und Rangfolge klar unterscheiden:** Punkt- und Tabellenfarben beziehen sich weiterhin auf den ungewichteten Winkel-RMS mit der festen Farbskala. Die gewichtete/Stokes-/Mittelwert-Landschaft erhält eine eigene neutrale relative Farbskala für die tatsächliche Fitgröße. Der Winkel-RMS bleibt als zusätzliche absolute Winkelabweichung in der Liste und im Hover verfügbar. Die Kennzahlenleiste nennt jetzt den „Winkel-RMS des besten Fits“ und bei abweichender Zielfunktion zusätzlich dessen Fit-Abweichung. Die Liste ist nach der Fit-Zielfunktion geordnet; der RMS-Spaltenkopf behauptet dabei keine RMS-Sortierung mehr.

**Wenn ausdrücklich der Winkel-RMS minimiert werden soll:** Im Schichtmodell „Suchoptionen und Unsicherheiten“ → „Fitverfahren und Unsicherheiten“ öffnen, Zielfunktion Δ/Ψ, gleiche Winkel als gemeinsamer Fit aller Einzelwerte und Messunsicherheiten **„Ungewichtet fitten“** wählen. Anschließend neu fitten. „Im Plot-Ausschnitt neu fitten“ berücksichtigt die aktuellen Fit-Einstellungen; ein Umschalten der Plotansicht allein ändert diese Einstellungen nicht.

Die Zoom-Nachberechnung behält bestätigte eindimensionale Minimum-Anker zusätzlich zum regulären Raster exakt bei. Zweidimensionale Netze enthalten neben Winkel-RMS nun auch die tatsächlich berechnete Zielfunktion für jeden Stützpunkt. CSV-Ausgaben führen Fit-Abweichung, Einheit und Winkel-RMS getrennt; JSON speichert zusätzlich die gewählte Fehleransicht. Optionale Konfidenzgrenzen bleiben standardmäßig aus; in einer 3D-Fitgrößenansicht werden keine Linien mit fremden RMS-Höhen eingeblendet, die 2D-Parametergrenzen bleiben optional verfügbar.

## Schichteditor und Auswertung in 1.4.0

**Ein Schichteditor für Modell und Suche.** Die zusätzliche Vorschau und der getrennte Parameterraum entfallen. Jede Karte zeigt ihre Nummer, Rolle, Materialname sowie n/k/d. Einfallsmedium und Substrat sind als halbunendlich gekennzeichnet. Unter einem als **X** oder **Y** gewählten Feld erscheinen dessen Suchgrenzen und lineares/logarithmisches Raster; bei fixierten Feldern entfallen diese zusätzlichen Eingaben. Die übrigen Optionen stehen unter „Suchoptionen und Unsicherheiten“. Grenzen und Fitrollen werden mit einer Sitzung gespeichert, Modellwerte mit der Modelldatei. Reine Suchänderungen verändern den Speicherstatus der Modelldatei nicht.

**Schichten genau platzieren.** Die kleinen **＋** zwischen den Medien fügen einen Film an genau dieser Grenzfläche ein, auch direkt unter dem Einfallsmedium oder direkt über dem Substrat. Neue Dicke 0 nm; Fitparameter folgen ihrer ursprünglichen Schicht beim Einfügen, Verschieben und Löschen. Nummerierung weiterhin Substrat [0], nach oben aufsteigend. Rückgängig bleibt verfügbar.

**Material direkt am Ziel.** Das Material-Dropdown unter jedem Schichtnamen übernimmt n/k und vorhandene Unsicherheitsangaben ausschließlich in diese Karte, mit Materialname und unveränderter Dicke. Abweichende Wellenlängen benötigen weiterhin eine Bestätigung. Die separate Materialbibliothek bleibt zum Bearbeiten/Speichern vorhanden; ihr Zielfeld nennt die Schicht ausdrücklich.

**Messkommentare vollständig lesen.** Die Nummern-/Winkelspalten sind kompakter, Quelle/Kommentar nutzt den restlichen Platz. Kommentare stehen zuerst und umbrechen vollständig; die Quelle folgt darunter.

**Warnungen vor ungeprüfter Übernahme.** Ein stets sichtbarer Hinweisblock benennt periodische Mehrdeutigkeit, mehrere Familien mit RMS ≤ 0,1°, gesättigte/rangschwache Fits, starke Parameterkopplung und breite gut passende Abschnitte des ausgewählten Talasts. Auch schlechte beste Fits und globale Randminima werden hervorgehoben. ≤ 0,1° dient zur Kennzeichnung sehr guter Fits; die Warnung vor relativ schlechter Passung erscheint bei > 1°. Beide Schwellen sind Orientierungen, keine statistischen Grenzen. Hinweise bleiben beim datierten Fit, auch wenn Eingaben geändert werden. Zusätzliche Winkel oder unabhängig bekannte Parameter helfen, Mehrdeutigkeit einzugrenzen.

**Gleichwertige Wiederholungen gleichwertig darstellen.** Eine eingeklappte Periodenfamilie zeigt Anzahl und gemeinsamen RMS, keinen einzelnen bevorzugten Parameterwert. Aufklappen öffnet eine zentrierte Tabelle aller gespeicherten Wiederholungen mit gleicher Darstellung. Eine Zeile wählt das Wertepaar für die Diagramme. Die gerade dargestellte Wiederholung ist ausdrücklich benannt; sie erhält dadurch keine höhere physikalische Wahrscheinlichkeit. Auch bei engerem Suchbereich können weitere periodische Lösungen außerhalb liegen.

**Taläste und Grenzen.** Bei einem Messwinkel und zwei stark gekoppelten oder numerisch schwachen Parametern werden von den bestätigten Lösungen aus getrennte lokale Talverläufe fortgesetzt. Die Schritte berücksichtigen beide Suchrasterskalen; zusätzlich wird bei steilem Verlauf verkleinert. Jeder Ast endet beim Erreichen einer Grenze eines der beiden Parameter. Es gibt keine Fortsetzung entlang des Randes und keinen Neustart des Astes hinter dieser Grenze. Bis zu 32 Startlösungen werden fortgesetzt; ausgelassene Äste werden angegeben. Lokale Fortsetzung kann weitere Äste übersehen.

Die Astwahl nennt **Familie und Wiederholung**. Gleichungen gelten lokal an dieser Lösung; von verschiedenen Lösungen aus fortgesetzte Pfade können sich überlagern. Andere bestätigte Wurzeln auf demselben Pfad werden exakt aufgenommen und im Profil nummeriert. Talpunkte sind direkt nachgerechnete Modellwerte, keine zusätzlichen lokalen Minima. Bei anderen Datenlagen erklärt die Diagnose, weshalb kein Profil berechnet wird. Der Export nennt Ast, Familie und Wiederholung. **95-/99-%-Darstellung ist standardmäßig ausgeschaltet** und befindet sich bei den optionalen Diagnosen; RMS-Farben und Talspannen sind keine Konfidenzgrenzen.

**Plot-Ausschnitt neu berechnen.** In den Diagrammoptionen der Fehlerlandschaft lässt sich ein gezoomter Parameterbereich mit dem angezeigten Fitmodell dichter abtasten. Für einen Parameter verwendet ElliFit 241 reguläre Stützstellen plus exakte Minimum-Anker. Im Konturplot sind es 161 × 161 Stützstellen. **Automatisch** startet die Neuberechnung nach einer kurzen Zoompause. Während der Berechnung und für einen bereits berechneten Ausschnitt ist der Button ausgegraut. Die Darstellung nutzt den Überlapp mit dem bisherigen Suchbereich.

**Im Plot-Ausschnitt neu fitten.** Sobald sich der sichtbare Parameterbereich tatsächlich ändert, kann ElliFit mit diesen Grenzen neu suchen. Das kann einen zuvor noch nicht untersuchten Bereich einschließen. Unberührte Parameterachsen behalten ihre Suchgrenzen. Der Fit muss zu den aktuellen Daten und zum aktuellen Modell gehören. Durch Zurücksetzen des Zooms kehrt die Ansicht zu den ursprünglichen Suchgrenzen zurück.

## Korrektur nach DAT-Import in 1.3.2

Die Meldung `[TypeError("'numpy.bool' object is not iterable"), TypeError('vars() argument must have __dict__ attribute')]` konnte nach einem bereits erfolgreichen Import auftreten. Ursache war ein NumPy-Wahrheitswert in der anschließenden Wiederholungsanalyse bei stark verteilten Δ-Werten. Er wird nun ausdrücklich in einen normalen Python-Wahrheitswert umgewandelt, sodass Statistik und Fitberichte als JSON übertragbar bleiben. Messwerte und Regeln für geeignete Wiederholungen werden dadurch nicht geändert; fehlende Unsicherheit bleibt unbekannt. Der Fehler wurde mit der neu hochgeladenen privaten DAT und einem unabhängigen synthetischen Auslöser reproduziert und behoben. Private Dateien werden nicht mitgeliefert.

## Erste Auswertung

1. **Schichtmodell prüfen.** Einfallsmedium, Filme von oben nach unten und halbunendliches Substrat einstellen. **18 Materialien und 11 Schichtvorlagen** mit typischen Startwerten sind enthalten; Herkunft und Annahmen siehe [Materialbibliothek](MATERIALIEN.md) und Materialnotizen. Wellenlänge und Δ-Konvention befinden sich im ausklappbaren Bereich „Optische Einstellungen und Dateien“. Voreinstellung: **632,8 nm** und Elli-kompatibles Δ.
2. **Messdaten laden.** Bei winkelabhängigen `.phi`-, `.dat`-, `.txt`- oder `.csv`-Dateien enthalten die ersten drei numerischen Spalten Einfallswinkel, Δ und Ψ in Grad. Bei Zeitreihen mit Δ und Ψ kommt der Einfallswinkel aus dem Dateikopf oder der Importzuordnung. Winkel werden gegen die Oberflächennormale gemessen. UTF-8/Windows-1252, Dezimalkomma/Dezimalpunkt und Kommentare hinter `>>` werden unterstützt. Alternativ Einzelwerte eingeben.
3. **Zeilen auswählen.** Standard: **100 Einträge je Seite und „Ohne Gruppen“**. Die Seitenlänge ist als positive ganze Zahl frei wählbar; Vorschläge sind 25, 50, 100, 250, 500 und 1 000. Der Reihenfolgeknopf wechselt zwischen Dateianfang und Dateiende zuerst. Originaldaten, Zeilennummern und Auswahl werden dadurch nicht umsortiert. Das globale Häkchen wählt alle geladenen Zeilen unabhängig von Filter und Seite. „Gefilterte wählen“ ergänzt die aktuelle Ansicht. Gruppen können optional nach Winkel oder Quelle gebildet, ein-/ausgeklappt und gemeinsam ausgewählt werden; „Automatisch“ gruppiert wiederholte Winkel. Gruppen und ihre Zeilen folgen der gewählten Richtung nach ihrem ersten beziehungsweise letzten Auftreten in der Datei. Ein teilweise ausgewähltes Gruppenhäkchen zeigt einen Zwischenzustand. `Umschalt`-Klick wählt einen Bereich der angezeigten Reihenfolge. **„Anfang“ und „Ende“** springen direkt zur ersten beziehungsweise letzten Seite. Mit der **Seiteneingabe** werden beliebige Seiten erreicht; **„Messung #“** springt zu einer Nummer aus der #-Spalte und hebt das Ziel hervor. **„Letzte Messung“** zeigt unabhängig von der Anzeigerichtung die letzte nicht ausgefilterte Messung in ursprünglicher Dateireihenfolge. Zielgruppen werden bei Bedarf aufgeklappt. Filter und Fit-Auswahl bleiben erhalten; ein herausgefiltertes Ziel wird erklärt. Sitzungen speichern Seitenlänge, Richtung und Gruppierung; alte ausdrücklich gespeicherte Gruppierungsoptionen bleiben erhalten.
4. **Einen oder zwei Parameter wählen.** Unter n/k/d direkt **fix**, **X** oder **Y** setzen; an aktiven Feldern Grenzen und Suchraster anpassen. X ist der erste, Y der zweite Fitparameter. Voreinstellungen: **d = 0,1–1 000 nm logarithmisch**, **n = 1–4 linear**, **k = 0–10 mit logarithmischen positiven Stützstellen plus exakt null**. Ohne freien Parameter startet kein Fit. Weitere Optionen im Schichtmodell unter „Suchoptionen und Unsicherheiten“.
5. **Global suchen.** Mehrere ausgewählte Winkel ergeben automatisch einen Mehrwinkelfit. Wiederholungen werden standardmäßig gemeinsam gefittet. Mittelung und eine Rückfrage lassen sich unter „Fitverfahren und Unsicherheiten“ wählen. Während der Berechnung sind Eingaben und Ergebnisansichten ausgegraut und gesperrt. Ein sichtbares Fortschrittsfeld bleibt aktiv; dort kann die laufende Suche abgebrochen werden. Nach Abschluss der Suche bleibt die Sperre mit „Ergebnisse werden dargestellt“ bestehen, bis Lösungsliste, Diagramme und gegebenenfalls Talprofil fertig gezeichnet sind. Danach wird die Oberfläche wieder farbig und die Seite springt automatisch zur Auswertung. Auch bei Abbruch oder Fehler werden die Bedienelemente freigegeben; dabei bleibt die Scrollposition erhalten.
6. **Lösungsfamilien vergleichen.** Sichtbare Warnungen beachten. Periodenfamilie aufklappen und eine gleichwertige Wiederholung wählen; nichtperiodische Zeilen und nummerierte Plotpunkte sind ebenfalls anklickbar. Der Modellvergleich folgt der Auswahl. „Fitparameter übernehmen“ überträgt die Werte; anschließend das Modell speichern.

**Bildschirmaufteilung.** Die Vorbereitung zeigt Messliste und Schichtmodell auf breiten Bildschirmen nebeneinander. In der Auswertung teilen sich Lösungsliste, Fehlerlandschaft und Modellvergleich die volle Breite. Ein Diagramm kann vergrößert werden. Auf schmalen Bildschirmen schalten zwei Diagrammtasten die Ansicht um. Δ und Ψ lassen sich untereinander mit gemeinsamer x-Achse anzeigen.

**Ergebnisse mit eindeutigem Eingabestand:** Eine Überschrift nennt Zeitpunkt und Modell des angezeigten Fits. Stimmen die aktuellen Eingaben damit überein, ist der Status grün. Nach Änderungen wird ausdrücklich ein **früherer Eingabestand** angezeigt. Die Hinweisübersicht und die Diagnosen sind ebenfalls diesem Fit zugeordnet; „Fit abgeschlossen“ wird bei geänderten Eingaben als Abschluss der früheren Berechnung erklärt. Rückgängig kann den passenden Stand wiederherstellen. Reine Anzeigeänderungen wie Zoom, Filter, Seitenlänge oder Reihenfolge machen einen Fit nicht veraltet.

Die **Messbezeichnungen** sind in die weiße Kennzahlenleiste mit Winkel-RMS, Messanzahl und Rechenzeit integriert. Weitere Namen, Kommentare und Quellen werden dort aufgeklappt. Zähler und Unsicherheitsdiagnosen dieser Ergebnisansicht bleiben bei den tatsächlich gefitteten Messungen; die aktuelle Auswahl für den nächsten Fit steht separat an der Messliste. Ein Filter ändert keine Auswahl.

**Lösungen auswählen, ohne den Zoom zu verlieren:** Ein sichtbarer gewählter Punkt erhält die vorhandenen Achsenbereiche. Liegt er außerhalb, wird der Bereich unter Beibehaltung seiner Zoomstufe dorthin verschoben. Auch die Vergleichsansicht und eine gedrehte 3D-Kamera bleiben beim Lösungswechsel erhalten. Neue Fits und bewusste Achsen-/Darstellungswechsel beginnen eine passende neue Ansicht. Jeder neue **Einparameterfit startet mit logarithmischer Winkel-RMS-Achse**, auch nach einer linearen Parameter-Y-Achse im Zweiparameterfit oder einer vorher manuell linear gestellten Fehlerachse. Danach kann die Fehlerachse weiterhin manuell umgeschaltet werden. Bei Zweiparameterfits folgen X/Y wie bisher den Suchrastern. Minima tragen helle, abgesetzte und anklickbare Nummern mit Verbindung zum Punkt; bevorzugte Position unter dem Punkt, bei Platzmangel versetzt. Achsenticks und nötige Dezimalstellen werden beim Zoom neu berechnet, auch für die Null-/Log-Hybridachse und beide Winkelachsen. Kleine positive Werte werden nicht zu null gerundet. Autoscale richtet sich weiterhin nach Daten und nicht nach dem eingefärbten Hintergrund.

**Mausrad mit Verweilzeit:** Zunächst wird die Seite gescrollt. Ruht der Zeiger etwa **0,5 Sekunden** über einer Liste oder einem Diagramm, wird dort lokales Scrollen beziehungsweise Diagrammzoom aktiviert; eine dezente Umrandung zeigt die Freigabe. Fortlaufendes Seitenscrollen bleibt auf der Seite, auch wenn sich eine Liste unter den Zeiger bewegt. Zum lokalen Wechsel kurz aufhören und verweilen. Verlassen des Bereichs beendet die lokale Freigabe; **Alt+Mausrad** bedient ihn sofort lokal. Der bisherige global/lokal-Schalter entfällt. Scrollleisten sowie Ziehen/Drehen der Diagramme bleiben verfügbar. Strg/Command-Zoom und horizontales Umschalt-Scrollen werden berücksichtigt. In geöffneten Dialogen bleibt das Scrollen im Dialog. **Ausnahme Konturplots:** Dort ist Mausrad-Zoom seit 1.4.2 vollständig abgeschaltet; Rechteck-Zoom und Werkzeugleiste bleiben verfügbar.

**Hinweise kompakt:** Die aufklappbare Übersicht „Hinweise zu diesem Fit“ nennt den Zeitpunkt der zugehörigen Berechnung und gruppiert Meldungen nach Art: allgemeine Informationen **blau**, Erledigt-/Erfolgsmeldungen **grün**, Warnungen **gelb** und kritische Hinweise **rot**. Weniger wichtige Details sind standardmäßig eingeklappt. Kritische Hinweise, etwa ein globales Minimum an einer künstlichen Suchgrenze, bleiben sichtbar. Parameterkopplung, Talverlauf und Unsicherheitstabellen befinden sich zusätzlich in einem aufklappbaren Analysebereich unter den Diagrammen.

**Nur Messungen derselben unveränderten Probe gemeinsam fitten.** Gleiche Winkel belegen keine gleiche Probe. Die ursprüngliche `.dat`-Sammlung enthält unterschiedliche Probenkommentare und ist deshalb nicht automatisch eine gemeinsame Wiederholungsserie.

Die mitgelieferte **synthetische Referenz** hat d = 118 nm und n = 1,46. Das Modell startet bei d = 80 nm; die globale Suche sollte 118 nm wiederfinden. Die Referenz ist rauschfrei und liefert keine experimentelle Unsicherheitsangabe. Für die ursprüngliche reale `.phi`-Probe ist nur die Wellenlänge bestätigt; ohne verifizierten Schichtaufbau und feste Materialwerte wird kein physikalisch validiertes Probenergebnis behauptet. Private Originaldateien und Handbuch sind nicht im öffentlichen Repository enthalten.

## Modelle, Materialien und Rückgängig

Modelle werden als UTF-8-JSON im Modellordner gespeichert und aus einer Liste geladen. Standardordner: `models`. Einzelne Dateien können geöffnet und heruntergeladen werden. Elli-`.cfg` wird nicht direkt importiert; ein solches Dateiformat liegt nicht vor.

**Dateiname und Speicherstatus** stehen direkt unter der Modellauswahl; Materialien besitzen dieselbe Dateileiste. „Gespeichert“ ist grün, „Geändert · nicht gespeichert“ gelb, ein noch nicht gespeichertes neues Dokument blau. Die Anzeige vergleicht den Inhalt mit dem zuletzt erfolgreich geladenen oder gespeicherten Stand. Nur tatsächliche Dokumentänderungen zählen: Suchgrenzen oder Fitparameterrollen allein machen die Modelldatei nicht geändert. Der Status reagiert bereits beim Tippen. Dateiänderungen durch andere Programme werden nicht laufend überwacht.

| Aktion | Verhalten |
|---|---|
| **Speichern** | Überschreibt die zugeordnete Datei nach Rückfrage. Ohne Änderungen deaktiviert. Bei einem neuen/importierten Dokument wird zuerst nach dem Dateinamen gefragt. |
| **Speichern unter …** | Fragt nach einem frei wählbaren Dateinamen im aktuellen Bibliotheksordner. `.json` wird ergänzt; bestehende Dateien werden nur nach einer zusätzlichen Rückfrage ersetzt. Das Dokument ist anschließend der neuen Datei zugeordnet. |
| **Öffnen … / Listenauswahl / Neu** | Bei geänderten Dokumenten: **Speichern**, **Verwerfen** oder **Abbrechen**. Auch Referenz- und Sitzungswechsel schützen geänderte Modelle. Ein unveränderter neuer Standardentwurf benötigt keine Verwerfungsrückfrage. |
| **JSON exportieren** | Lädt eine separate Kopie herunter. Ändert weder die Dateizuordnung noch den Speicherstatus im Bibliotheksordner. |

Dateiname und frei editierbarer Modell-/Materialname sind unabhängig. „Speichern“ benennt eine Datei nicht um. Ein von außen geöffnetes JSON ist zunächst ein Import; die ursprüngliche Datei wird nicht automatisch überschrieben. Zielordner ist der in ElliFit gewählte Modell- beziehungsweise Materialordner, der im Dialog angezeigt wird. Dateinamen ohne Pfadangabe verwenden; unzulässige Windows-Zeichen und reservierte Gerätenamen werden abgewiesen. Abbruch oder fehlgeschlagenes Schreiben erhalten den aktuellen Entwurf und den bisherigen Speicherpunkt. `Strg+S` speichert das Modell beziehungsweise bei geöffnetem Materialdialog das Material; `Strg+Umschalt+S` öffnet „Speichern unter …“. Beim Verlassen/Neuladen einer Seite mit Änderungen fragt der Browser nach.

Das Schließen der Materialbibliothek behält den Materialentwurf; „Werte übernehmen“ überträgt ihn ins Schichtmodell und macht dieses gegebenenfalls geändert. Die Materialdatei wird dadurch nicht automatisch gespeichert. Für Materialwechsel, neue Materialien und Materialimporte gelten dieselben Rückfragen wie für Modelle.

Die separate **Materialbibliothek** speichert Name, n, k, optionale Wellenlänge, Notizen und optionale Standardunsicherheiten u(n)/u(k) im Ordner `materials`. Materialien lassen sich aus einem Medium übernehmen, bearbeiten, als JSON importieren/exportieren und auf Luft, Film oder Substrat anwenden. Die Schichtdicke bleibt erhalten. Bei abweichender Wellenlänge erscheint eine Rückfrage; eine Dispersionsumrechnung findet nicht statt. Ein absorbierendes Einfallsmedium wird nicht zugelassen.

**Mitgeliefert sind 18 typische Materialien bei 632,8 nm:** Si, SiO2, Quarzglas, ALD-Al2O3, HfO2, ALD-TiO2, Si3N4, ITO, PMMA, Polystyrol, PDMS, N-BK7, BOROFLOAT 33, Au, Ag, Al, Wasser und Luft. Die Namen enthalten keinen Zusatz „Beispiel“; Herkunft und Prozessabhängigkeit stehen in den Materialnotizen. Typwerte sind keine Kalibrierwerte, optionale Unsicherheiten bleiben unbekannt. SiO2 verwendet einen gemeinsamen Film-Startwert n = 1,46; ALD-Al2O3 bei n = 1,65. Die [vollständige Übersicht](MATERIALIEN.md) nennt n/k, Quellen und Annahmen.

**Die 11 Schichtvorlagen** enthalten unter anderem Si + SiO2, Si + natives SiO2 + ALD-Al2O3 sowie PMMA-/Polystyrolfilme auf nativ oxidiertem Si und auf Glas. Native Anfangsdicke: 1,5 nm; ALD-Al2O3: 20 nm; Polymere: 100 nm. Modellnamen lesen sich vom Substrat zur Oberfläche, der Editor zeigt den Aufbau von oben nach unten. Bei transparentem Glas muss die Rückseitenreflexion vom erfassten Signal getrennt beziehungsweise unterdrückt sein; ElliFit berücksichtigt sie nicht. PMMA/Glas hat zudem wenig Indexkontrast. Alle Annahmen stehen in den Modellnotizen.

**Bei eigenen Bibliotheksordnern:** Die Ordnerauswahl bleibt erhalten. Neue JSON-Dateien aus dem entpackten `materials`-/`models`-Ordner ergänzen oder den Ordner in ElliFit umstellen. Eigene gleichnamige Dateien vorher sichern; eigene Modelle werden nicht automatisch umbenannt.

**Schichtkennungen zählen vom Substrat nach oben:** Das Substrat trägt **[0]**, der Film direkt darüber **[1]**, der nächste **[2]** usw.; oben steht die höchste Filmnummer. Das Einfallsmedium bleibt unnummeriert. Dieselbe Kennung steht im Diagramm, neben dem Namen, in Auswahlfeldern, Achsen und Ergebnissen. Nummern werden beim Umordnen angepasst und sind kein Teil des Materialnamens. Die optische Reihenfolge und die gespeicherten Schichtpfade bleiben erhalten. Neu hinzugefügte Schichten starten mit **d = 0 nm**.

Der Rückgängig-Pfeil stellt Modellbearbeitung und numerische Sucheinstellungen wieder her, einschließlich gelöschter/verschobener Schichten und angewendeter Materialien. Wiederherstellen ist ebenfalls möglich. Gespeicherte Dateien und Messdatenlöschungen werden dadurch nicht zurückgenommen. Die Historie umfasst bis zu 80 Schritte und gilt für das aktuelle Modelldokument; Öffnen/Neu/Sitzungswechsel beginnen eine neue Historie. „Speichern unter …“ erhält die Bearbeitungshistorie, die Dateizuordnung bleibt beim Rückgängig bei der aktuellen Datei. Entspricht der zurückgenommene Inhalt wieder dem Speicherpunkt, erscheint erneut „Gespeichert“. Wiederholte Änderungsereignisse ohne Inhaltsänderung erzeugen keinen leeren Rückgängig-Schritt. `Strg+Z` außerhalb eines Texteingabefeldes wirkt ebenfalls auf diese Historie.

Eingabefelder und Parameteranzeigen verwenden **eine Nachkommastelle für Dicken in nm und drei für n, k und Winkel**. Kleinere Werte erhalten zusätzliche Nachkommastellen oder eine Exponentialdarstellung, damit beispielsweise k = 10⁻⁸ von null unterscheidbar bleibt. **Die kleinen Pfeile rechts am Zahlenfeld** ändern n/k normalerweise um 0,001 und d um 0,1 nm; bei kleinen Werten wird der Schritt angepasst. Eine besondere Bedienung über Tastaturpfeile ist nicht erforderlich. Ergebnisse werden intern mit voller Gleitkommapräzision berechnet; unveränderte gerundete Felder runden das Modell nicht. Vollständige Werte bleiben in JSON und CSV erhalten. Dezimaltrennzeichen ist das Komma, Tausendertrennung ein Leerzeichen. JSON verwendet sein standardisiertes Zahlenformat mit Punkt.

## Eigene Probelösungen ausprobieren

Nach einer Suche können am Ende der Lösungsliste **ein oder zwei Parameterwerte** samt optionalem Namen eingegeben werden. **„Werte der Auswahl“** übernimmt die aktuell angezeigte Familie beziehungsweise Probelösung als Ausgangspunkt. **„Ausprobieren“** berechnet direkt die theoretischen Winkel, Residuen und den Winkel-RMS mit dem Modell und den ausgewählten Daten des abgeschlossenen Fits.

Diese Werte werden **nicht optimiert**. Probelösungen erscheinen separat als **T1, T2, …**, lassen sich anklicken und sind als eigene Markierungen in den Diagrammen sichtbar. Die gefundenen Minima, deren Rangfolge und die ausgewiesene beste Fitgüte bleiben erhalten. Für Probelösungen werden keine Fitunsicherheiten oder lokalen Fitting-Gleichungen ausgegeben. Eine gegebenenfalls angezeigte Messverträglichkeit ist ein direkter Mittelwertvergleich bei festen übrigen Modellwerten.

Physikalisch zulässige Werte außerhalb der Suchgrenzen sind möglich und werden gekennzeichnet. d = 0 nm kann auch nach einer logarithmischen Suche ausprobiert werden; die Darstellung berücksichtigt den Nullpunkt. Ungültige n/k/d-Werte werden abgewiesen. Mit **„Ins Modell übernehmen“** wird auch eine Probelösung übernommen; die Modellbearbeitung lässt sich rückgängig machen. Entfernen einer Probelösung verändert keine Fitfamilie.

Probelösungen lassen sich als eigenes **CSV** exportieren. Der vollständige **Fitbericht-JSON** enthält ihre Werte getrennt von den Optimierungsergebnissen und kennzeichnet den tatsächlich angezeigten Vergleich. Die Sitzungsdatei speichert weiterhin die Eingaben; nach dem Öffnen müssen Fits und Probelösungen neu berechnet werden.

## Diagramme und feste RMS-Farbstufen

**Neue Fits übernehmen die Skalen der Suchraster** für die zugehörigen Parameterachsen. Auch ein Wechsel des Suchrasters zwischen linear/log aktualisiert die Darstellung. Danach lassen sich die Anzeigeachsen unabhängig über die Logarithmus-Häkchen umschalten, ohne einen neuen Fit zu starten. Die RMS-Achse eines Einparameterfits bleibt separat einstellbar. Der Winkelvergleich startet mit linearer Winkelachse; der Einwinkel-Parametervergleich übernimmt die Skala seines Kurvenparameters.

**Schichtkennungen** stehen größer links neben den farbigen Kästchen und Eingabeschichten. Kompakte Symbole wie **d[1], d[2], n[1], n[2]** erscheinen in Gleichungen, Punktinfos und Ergebnisköpfen. Das Substrat heißt entsprechend **n[0]** beziehungsweise **k[0]**, das Einfallsmedium **n[Einfall]**. Vollständige Materialnamen bleiben auf Achsen und in Tabellen erhalten.

Beim ungewichteten gemeinsamen Winkelfit zeigt die Fehlerlandschaft den **Winkel-RMS** gegen den freien Parameter, mit zusätzlichen lokalen Stützstellen nahe den Minima. Das entspricht bis auf den konstanten Faktor √(2N) der Wurzel der Fehlerquadratsumme und ist leichter über unterschiedliche Punktzahlen zu vergleichen. Bei zwei Parametern erscheinen ein Konturplot oder eine drehbare 3D-Fläche. **Kleinere Werte sind besser; die besten Fits liegen in den Minima.**

Die **3D-Fläche verwendet ein adaptives Dreiecksnetz**. Bestätigte Minima und zusätzlich berechnete Talpunkte sind selbst Stützpunkte dieser Fläche. Schmale Talumgebungen werden quer zum Tal und anhand weiterer Modellrechnungen innerhalb der Dreiecke nachberechnet. Dadurch liegen die Talpunkte nicht mehr unter einer nur aus einem zu groben Rechteckraster interpolierten Landschaft. Die Fläche zwischen Stützpunkten bleibt eine Näherung; ein endliches Netz kann weitere Details übersehen. Die Kontur enthält das globale Suchraster, die nachgerechneten Talpunkte und separat umrandete Lösungsregionen. Der globale Suchalgorithmus wird durch die Darstellungsverfeinerung nicht ersetzt.

```text
RMS = sqrt[Σ(wrap(Δtheo − Δexp)² + (Ψtheo − Ψexp)²) / (2N)]
```

| Winkel-RMS | Farbe |
|---|---|
| bis einschließlich 0,001° | dieselbe kräftige Grünfarbe, ohne Farbsprung |
| 0,01° | mittlere Grünabstufung |
| 0,1° | klares Grün für einen sehr guten Fit |
| 1° | Gelb |
| 10° | Orange |
| 100° | Rot |
| 142,3° (theoretisches Maximum) | Pink |

Zwischen 0,001° und dem theoretischen Höchstwert von √[(180² + 90²)/2] ≈ 142,3° wird die Farbe über die Dekaden interpoliert. Von 0,1° bis 0,001° geht das Grün kontinuierlich in ein kräftigeres, satteres Grün über. Pink wird erst am Höchstwert erreicht; es gibt keinen violetten Abschnitt und kein gleichfarbiges Plateau ab 100°. Die Farbskala ist bei jedem Datensatz gleich und gilt für Tabelle, Kontur, 3D und nummerierte Minimum-Punkte. Die Tabelle ist dezent hinterlegt; Punkte sind kräftiger mit heller Umrandung. Im **1D-Plot wird auch der Hintergrund nach dem jeweiligen y-Wert eingefärbt**, mit geringerer Deckkraft und einer dunklen Kurve. Das gilt sowohl für die logarithmische als auch für die lineare y-Achse. Der Hintergrund wird nur im sichtbaren Diagrammbereich gezeichnet und folgt Zoom, Verschieben und Autoscale; seine Ausdehnung zählt nicht zu den Daten. **Autoscale richtet sich ausschließlich nach Kurve und Minimum-Punkten.**

Die Farblegende und die automatische 1D-Achsenskalierung reichen nach oben höchstens bis zum theoretischen RMS-Maximum. Legende, Hintergrund und Marker verwenden dieselbe Farbdefinition. Die Konturfarbe wird logarithmisch abgestuft, ihre Legende und die Hoverangaben zeigen den **RMS in Grad**. In 3D ist die Höhe der RMS auf einer logarithmischen z-Achse: kleine Werte ergeben Täler. Numerische Nullwerte werden in logarithmischen Höhen nur zur Darstellung bei 10⁻⁹° begrenzt; tatsächliche RMS-Werte bleiben im Bericht und in Exporten erhalten. Es gibt keine zusätzliche transformierte Fitgüte-Kennzahl und keine entsprechende CSV- oder JSON-Spalte.

**Der Winkel-RMS beschreibt die absolute Übereinstimmung in Winkeln, keine statistische Signifikanz und keine physikalische Plausibilität.** Er bleibt beim bloßen Vervielfachen derselben Messwerte gleich. Seine Bewertung hängt weiterhin von Probe, Messgeometrie und Gerätestreuung ab. Ein kleiner RMS bestätigt weder Eindeutigkeit noch das Schichtmodell. Ein R² ist wegen zyklischem Δ und möglicher Mehrdeutigkeit kein sinnvoller Standard.

Ein Winkel-RMS über 1° bis einschließlich 10° wird als **„Fit relativ schlecht“** gekennzeichnet. Über 10° lautet der Befund **„Fit sehr schlecht“**.

Die Ergebnisliste wird nach der **gewählten Zielfunktion** sortiert. Bei Kovarianzgewichtung oder Stokes-Abstand muss diese Reihenfolge nicht der Reihenfolge des ungewichteten Winkel-RMS und damit der Farbe entsprechen. Die absolute Fehlerquadratsumme Q bleibt aus der Ergebnisliste entfernt; im vollständigen JSON-Bericht ist sie für Diagnosezwecke enthalten.

**k = 0 auf einer logarithmischen Anzeige:** Null hat keinen Logarithmus. Bei einer k-Achse einschließlich null verwendet ElliFit deshalb `log10(1 + k/k0)` mit dem eingestellten kleinsten positiven Rasterwert k0. Nahe null ist diese Achse linear, darüber näherungsweise logarithmisch. Die Beschriftung zeigt die tatsächlichen k-Werte einschließlich null. Das ist in der Bildunterschrift erklärt. Das Suchraster enthält null separat und positive logarithmische Stützstellen; lokale Verfeinerung darf auch zwischen null und k0 liegen. k0 ist keine willkürliche Nachweisgrenze und ersetzt nicht kleine Werte durch null.

Im **Mehrwinkelvergleich** stehen Theorie und Messungen gegen den Winkel. Im **Einwinkelvergleich** stehen sie gegen den freien Parameter; Messpunkte liegen am Wert der ausgewählten Lösung. Bei zwei freien Parametern wird eine Dicke als Kurvenparameter bevorzugt, der andere Parameter bleibt auf dem gewählten Lösungswert fixiert und wird benannt. **Δ ist immer rot links, Ψ immer blau rechts.** Δ-Linien werden am 0°/360°-Sprung unterbrochen. Sehr große Messlisten werden nur bei der Punktdarstellung ausgedünnt; die Rechnung berücksichtigt alle ausgewählten Zeilen.

## Periodische Lösungen und Bereichsgrenzen

Für eine transparente variable Filmdicke bei einem Winkel gilt bei propagierender Welle:

```text
T = λ / [2 Re(sqrt(N_Film² − n_Einfallsmedium² sin²φ))]
```

Analytisch nachgewiesene Wiederholungen werden als **eine hervorgehobene Lösungsfamilie** dargestellt: Periode, Anzahl und nach Dicke geordnete Wiederholungen. Die ersten Werte sind direkt anklickbar, weitere ausklappbar. Bei zwei transparenten variablen Dicken sind zwei Perioden möglich. Bei gleichzeitig freiem n gilt die Dickenperiode nur beim jeweiligen festen n-Wert. Ähnliche Güte allein führt nicht zur Zusammenfassung. Bei Absorption, evaneszenter Ausbreitung oder mehreren unterschiedlichen Winkeln wird keine exakte allgemeine Dickenperiode behauptet.

Nicht globale Randminima werden aus der Ergebnisliste entfernt. Liegt das beste Minimum an einer künstlichen Suchgrenze, erscheint der Hinweis, den Bereich zu vergrößern. Die physikalische Grenze k = 0 wird ausdrücklich unterschieden. Eine praktisch flache Zielfunktion beziehungsweise eine rangdefiziente Sensitivität wird als fehlende Bestimmbarkeit gemeldet.

Seit 1.2.5 werden nicht globale Randminima **vor** der Erzeugung periodischer Kopien ausgeschlossen. Eine Randlösung kann bei freiem n nach einer Dickenverschiebung denselben Fehlerwert haben, ohne am neuen Ort ein inneres Minimum zu sein: Die Periode hängt von n ab. Solche Punkte wurden zuvor fälschlich als zusätzliche Familien ausgegeben. Die zweidimensionalen Optimierungen verwenden jetzt eine skalierte Jacobi-Matrix mit zentralen Differenzen. Sowohl gefundene Kandidaten als auch periodische Kopien werden zusätzlich auf zulässige Stationarität und lokalen Abstieg geprüft; unbestätigte Punkte werden erneut optimiert oder verworfen. Das ist eine numerische Kontrolle, kein mathematischer Vollständigkeitsbeweis.

Eine Familie kann viele Aliase enthalten. Bis zu 200 werden einzeln dargestellt; die analytische Gesamtzahl bleibt angegeben. Lokale Unsicherheiten gehören immer zur jeweiligen Familie beziehungsweise ausgewählten Wiederholung. Über periodische Aliase werden weder Parameter noch Unsicherheiten gemittelt.

## Ein Messwinkel, zwei Parameter und schmale Fehlertäler

Ein Messwinkel liefert zwei skalare Mittelwerte, Δ und Ψ. Mehrere Wiederholungen verbessern deren Bestimmung und die Streuungsschätzung, liefern aber keine zusätzliche Messgeometrie. Zwei freie Parameter bei einem Winkel ergeben einen **gesättigten Fit**: Auf Ebene der Mittelwerte bleiben `2 × Anzahl Winkel − Anzahl Parameter = 0` Freiheitsgrade zur unabhängigen Prüfung des Modells.

Das bedeutet **nicht automatisch eine kontinuierliche Kurve exakter Lösungen**. Bei vollem Rang der lokalen Jacobi-Matrix sind exakte Wurzeln lokal isoliert. Ein sehr schmales Fehlertal kann trotzdem viele annähernd gute Wertepaare enthalten: Der Einfluss des einen Parameters wird durch den anderen weitgehend kompensiert. Ein tatsächlicher Rangdefekt ist von dieser starken, aber endlichen Korrelation zu unterscheiden. Rang und Korrelation werden angezeigt; sehr hohe Korrelationen werden mit zusätzlichen Stellen ausgegeben, damit etwa −0,9999993 nicht irreführend wie exakt −1 aussieht. Die Rangprüfung ist numerisch und lokal; sie beweist keine globale Eindeutigkeit oder exakte Mannigfaltigkeit.

Bei passenden Daten können mehrere Familien beide Winkelmittelwerte praktisch exakt treffen. ElliFit kennzeichnet einen Treffer bei einem **RMS der Mittelwerte ≤ 0,000001°** als numerische Interpolation. Diese Toleranz ist eine Rechengenauigkeit, **keine experimentelle Unsicherheit**. Die Liste und die ursprüngliche Farbskala zeigen weiterhin den **RMS über alle Einzelmessungen**. Selbst bei genau getroffenen Mittelwerten bleibt darin die Wiederholstreuung stehen; dieser Streuungsanteil wird getrennt erläutert und nicht als zusätzlicher Fehler addiert. Numerisch gleichwertige Wurzeln erhalten eine stabile Reihenfolge nach ihrem ersten Wertepunkt im Suchbereich; diese Reihenfolge ist keine physikalische Präferenz.

Ein χ²red nahe 1 ist hier besonders leicht misszuverstehen: Werden zwei Mittelwerte exakt getroffen und wird die 2×2-Kovarianz aus denselben m lokalen Wiederholungen geschätzt, beträgt der verbleibende gewichtete Streuungsanteil **Q = 2(m−1)**. Mit dem bisherigen Nenner `2m−2` ergibt sich χ²red = 1 zwangsläufig. Das ist **kein unabhängiger Gütenachweis**. Die gesättigte Ergebnisliste zeigt deshalb einen Interpolationshinweis statt dieses Werts; im vollständigen Bericht bleibt er ausdrücklich diagnostisch erhalten.

Bei einem Winkel und starker Kopplung beziehungsweise schwacher Bestimmbarkeit ergänzt ElliFit:

- **Numerisches Talprofil:** Ein Parameter wird vorgegeben, der andere mit dem vollständigen optischen Modell erneut minimiert. Bei d/n wird n vorgegeben und d profiliert. Eine vorhandene exakte Dickenperiode begrenzt die numerische Phasensuche auf einen Zyklus; weitere in den Suchbereich fallende Kopien werden ergänzt. Kleine umrandete, abschaltbare Punkte zeigen die Talspur im Kontur-/3D-Plot, getrennt von den nummerierten Minima. Sie sind **keine zusätzlichen Lösungen**. Ein eigenes Diagramm zeigt den RMS der Winkelmittelwerte entlang dieses Profils. Die Kurve ist eine numerische Stichprobe der jeweils besten bedingten Anpassung; ein endliches Raster kann schmale oder zusätzliche Äste übersehen.
- **Lokale lineare Kompensation:** `p₁ ≈ p₁* + a(p₂−p₂*)`, berechnet aus der lokalen gewichteten Empfindlichkeit. Bei d/n wird nach Möglichkeit d als abhängige Größe angegeben. Die Relation und ihre Mitte folgen der ausgewählten Familie und periodischen Wiederholung. Sie gilt nur in der unmittelbaren Umgebung, mit festen übrigen Modellwerten und aktuellen Fitgewichten.
- **Optische Phasennäherung bei transparentem d/n-Film:** `d sqrt(n² − n_Einfall² sin²φ) ≈ C`, mit n_Einfall des Einfallsmediums. Die rechte Seite verändert sich zwischen periodischen Kopien exakt um λ/2. Konstante Phase allein hält die Fresnel-Amplituden jedoch nicht konstant: Diese Formel ist **keine exakte globale Δ/Ψ-Lösungskurve**. Das numerische Profil berücksichtigt die Amplituden vollständig.

Für einen gemeinsamen **95-%-Mittelwertvergleich** wird bei einem Winkel und aktiv verwendeter geeigneter Wiederholkovarianz S die Größe `T² = m r̄ᵀ S⁻¹ r̄` betrachtet. Für zwei Komponenten und m > 2 gilt unter unabhängigen normalverteilten lokalen Winkelabweichungen die Grenze `2(m−1)/(m−2) × F[2,m−2](0,95)`. Bei **drei Wiederholungen ist diese Grenze 798**, erheblich größer als die asymptotische χ²-Grenze. Entsprechende Profilpunkte sind im Profilplot und CSV gekennzeichnet. Dies ist eine bedingte Betrachtung ausschließlich der Messstreuung bei festen übrigen Modell- und Kalibrierwerten; keine globale Parameterintervall- oder Modellgültigkeitsaussage. Ohne geeignete aktive Kovarianz wird kein statistischer Bereich erfunden. Diese Behandlung des gemeinsamen Winkelmittelwerts ist vom weiterhin asymptotischen k-Nullvergleich zu unterscheiden.

## Messverträgliche Lösungsregionen

Bei zwei freien Parametern zeigt ein hervorgehobener Bereich die **Messverträglichkeit statt ausschließlich isolierter Minima**. **95 % und 99 %** sind umschaltbar. Türkise Umrandung und transparente Füllung im Konturplot haben eine andere Bedeutung als die feste RMS-Farbskala; in 3D werden die nachgerechneten Bereichsgrenzen eingezeichnet. Minima bleiben als Punktschätzungen markiert. Gleich gut interpolierende Familien besitzen keine durch den Fehlerwert belegte physikalische Rangfolge.

Die angegebenen Parameter-Spannweiten gehören zum Bereich der ausgewählten Familie und Wiederholung. **Sie sind keine frei kombinierbaren Werteintervalle:** Nur die Wertepaare innerhalb der Umrandung erfüllen den gemeinsamen Vergleich. Durch Suchgrenzen oder Profilabschnitte beschnittene Bereiche werden gekennzeichnet. Periodische Wiederholungen werden bei der Anzeige berücksichtigt und nicht als zusätzliche unabhängige Messinformation interpretiert.

Für einen Winkel wird der oben beschriebene endliche Hotelling-T²-Vergleich invertiert. Bei mehreren Winkeln werden die einzelnen Mittelwertvergleiche mit **Bonferroni-Korrektur** simultan berücksichtigt; diese Darstellung ist konservativ. Das gemeinsame Niveau beruht auf mindestens drei geeigneten unabhängigen Wiederholungen pro Winkel und lokalen Normalverteilungsannahmen. Automatische Kovarianzgewichtung muss aktiv sein; andernfalls wird kein statistischer Bereich behauptet.

Diese Regionen berücksichtigen **nur Messstreuung bei festem Schichtmodell und festen übrigen Modell-/Kalibrierwerten**. Sie sind weder eine Wahrscheinlichkeit für das wahre Parameterpaar noch eine Prüfung unbekannter systematischer Fehler. Die angezeigten lokalen Standardunsicherheiten sind keine abgesicherten engen 95-%-Intervalle bei nur drei Wiederholungen. Ein exakter Mittelwerttreffer bleibt mit einem falschen Schichtmodell möglich.

Bei einem erkannten schmalen Tal werden die Bereichsgrenzen mit erneut minimierten Profilquerschnitten und direkten Modellrechnungen verfolgt. Ein gewöhnliches Dreiecksnetz kann solche extrem dünnen gekrümmten Bänder sonst fälschlich in viele Inseln aufteilen. Zusätzliche nicht erfasste Profiläste können dennoch fehlen. Ohne Talprofil werden die Grenzen aus dem adaptiv berechneten Netz angenähert. Alle angezeigten Bereiche sind numerisch begrenzt; sie stellen keinen Vollständigkeitsnachweis dar. Das 95-%-Profil bleibt im separaten Profilplot als zusätzliche Diagnose erhalten, während die 95-/99-%-Wahl die umrandeten Regionen steuert.

Zusätzliche ausreichend verschiedene Messwinkel können Tal und Mehrdeutigkeiten einschränken und erstmals verbleibende Freiheitsgrade zur Modellprüfung schaffen. Mehr Wiederholungen desselben Winkels liefern dafür keinen Ersatz. Auch ein Mehrwinkelfit muss auf systematische Fehler und unzutreffende feste Material-/Schichtwerte geprüft werden.

## Messunsicherheiten aus Wiederholungen

Es gibt **keine pauschalen Eingabefelder für σΔ oder σΨ**. Bei Wiederholungen am gleichen Winkel, Ort und Azimut schätzt ElliFit die gemeinsame 2×2-Kovarianz aus den Δ/Ψ-Paaren. Δ wird dafür lokal um das Kreismittel entrollt, damit 359,99° und 0,01° benachbart bleiben. Für Fit auf Mittelwerte, rote Messpunkte und Diagnosen gilt derselbe arithmetische Δ-Mittelwert auf dem lokal entrollten Phasenzweig. Angezeigt werden Streuung der Einzelwerte s, Unsicherheit des Mittelwerts ū = s/√m und Δ/Ψ-Korrelation.

Mindestens drei geeignete, unterschiedliche Wiederholungen mit nicht singulärer Kovarianz sind technisch erforderlich. Drei Werte sind noch keine belastbare statistische Charakterisierung; bei wenigen Wiederholungen erscheint ein Hinweis. Exakt kopierte Werte, fehlende Streuung, zu große zyklische Streuung, singuläre Kovarianz und Hinweise auf Drift werden nicht als verschwindende Unsicherheit interpretiert. Einfache Lag-1-Korrelationen der geladenen Reihenfolge dienen als **Hinweis**, nicht als Nachweis von Drift oder Unabhängigkeit. Eine tatsächliche Zeitreihenanalyse ersetzt das nicht.

**Standard ist ein ungewichteter Fit.** Nur bei ausdrücklich gewählter automatischer Gewichtung und wenn **alle ausgewählten Winkel** geeignete Kovarianzen haben, wird der Winkel-Fit mit ihnen gewichtet:

```text
r = [wrap(Δtheo − Δexp), Ψtheo − Ψexp]
Q = Σ rᵀ Σ_Winkel⁻¹ r
χ²red = Q / (2N_Rohwerte − p), sofern genügend Freiheitsgrade vorliegen
```

Die Kreuzkorrelation und die Streuung innerhalb der Wiederholungen bleiben erhalten. Bei dieser vollständigen Gewichtung liefern **gemeinsamer Fit aller Einzelwerte und Fit der Mittelwerte mit korrekt fortgepflanzter Kovarianz dieselbe Lösung**. Rechenzeit wird durch exakte gruppierte Summenstatistiken gespart. Die lokalen Mittelwerte werden im Vergleichsplot gezeigt; Rohwerte bleiben im Bericht/Residuenexport verfügbar.

Fehlen passende Kovarianzen, wird der gesamte Fit ungewichtet durchgeführt und darauf hingewiesen. Dabei sind die Optionen verschieden: „Gemeinsamer Fit“ berücksichtigt alle Einzelwerte; ein Winkel mit mehr Wiederholungen erhält entsprechend mehr Gewicht. „Winkelmittelwerte“ gibt jedem Winkel ein Wertepaar und gleiches Gewicht. Die Rohdaten und ihre Streuung bleiben für die Statistik erhalten, aber ohne geeignete Kovarianzen wird keine statistische Gleichwertigkeit dieser beiden Schätzverfahren behauptet. Winkel innerhalb der einstellbaren Toleranz (Vorgabe 0,001°) werden am gemeinsamen mittleren Einfallswinkel modelliert.

Alternativ kann der **Stokes-Abstand** minimiert werden:

```text
s(Δ, Ψ) = [cos(2Ψ), sin(2Ψ) cos(Δ), sin(2Ψ) sin(Δ)]
Q = Σ ||s_theo − s_exp||²
```

Das vermeidet künstliche Δ-Empfindlichkeit nahe Ψ = 0°/90°. Die automatische Winkel-Kovarianzgewichtung ist dabei ausgeschaltet. Bei vollständigen Wiederholungen kann deren Kovarianz trotzdem zum Parameterunsicherheitsbeitrag fortgepflanzt werden. Der Winkel-RMS bleibt als zusätzliche absolute Winkeldiagnose sichtbar.

## Parameterunsicherheiten, Kalibrierung und schwaches k

Der Fit überträgt die Messstreuung auf die Parameter. Die lokale Jacobi-Matrix und die tatsächlichen Fitgewichte ergeben eine Kovarianzfortpflanzung; bei ungewichteten Schätzern wird eine Sandwich-Kovarianz verwendet. Bei Rangdefekt oder sehr starker Parameterkorrelation werden keine scheinbar präzisen lokalen Fehlerbalken ausgegeben. Ein Δ/Ψ-Paar liefert nur zwei unabhängige Größen: Ein exakter Zweiparameterfit bei einem Winkel bestätigt keine Eindeutigkeit.

Angezeigt werden **u statistisch**, **u Kalibrierung** und, soweit beide Beiträge bestimmbar sind, **u kombiniert**. Es gibt **keinen zusätzlichen pauschalen „Fitfehler“**, der die bereits fortgepflanzte Messunsicherheit nochmals addiert. Große Restfehler führen zu einem Hinweis auf Modell, Drift oder Kalibrierung; die Unsicherheiten werden nicht automatisch passend aufgebläht.

Optionale Kalibrierangaben stehen ausklappbar weiter unten: gemeinsame Standardunsicherheit des Winkels und der Wellenlänge; Unsicherheiten fester n/k-Werte werden über Materialien hinterlegt. Die Standardunsicherheit einer festen Filmdicke wird im Schichtmodell hinterlegt. Verschiedene Kalibrierquellen gelten hier als unabhängig; ihre Beiträge werden quadratisch kombiniert. Für einen bereits frei gefitteten n-/k-Parameter wird dessen hinterlegte Materialunsicherheit nicht zusätzlich gezählt. Korrelationen zwischen Kalibrierquellen werden noch nicht modelliert. Leere Felder bedeuten unbekannt, nicht nachgewiesen null. Die Kalibrierfortpflanzung ist lokal und bedingt auf die ausgewählte Lösungsfamilie.

Ab mindestens sechs geeigneten Wiederholungen je Winkel kann zusätzlich ein **paarweiser Bootstrap innerhalb der Winkelgruppen** für die beste Familie laufen (60 oder 120 Wiederholungen). Die aus den Originalmessungen geschätzten Gewichte bleiben dabei fest: ein bedingter Bootstrap. Er liefert ein näherungsweises lokales 95-%-Perzentilintervall für den statistischen Beitrag; Kalibrierung ist darin nicht enthalten. Werden lokale Grenzen erreicht, wird ein dadurch beschnittenes Bootstrapintervall unterdrückt und erklärt. Bei kleineren Stichproben bleibt es bei der lokalen Kovarianzfortpflanzung. Mehrere globale Lösungsfamilien können nicht durch ein einziges solches Intervall beschrieben werden.

Bei einem freien k wird **k = 0 ausdrücklich nachgerechnet**, bei zwei Parametern mit erneuter Anpassung des anderen Parameters. Ohne geeignete Messunsicherheiten wird nur die daraus entstehende Δ/Ψ-Änderung angezeigt. Es gibt keine pauschale Aussage, dass etwa k = 10⁻⁵ stets vernachlässigbar wäre: Der Einfluss hängt unter anderem von Dicke, Geometrie und Messstreuung ab.

Mit vollständiger Kovarianzgewichtung erfolgt ein näherungsweiser **einseitiger 95-%-Profilvergleich** mit Δχ² = 2,7055. Ist null vereinbar, wird eine Obergrenze nur für einen zusammenhängenden erkannten Profilbereich angegeben. Dies ist ein asymptotischer Vergleich mit geschätzten Kovarianzen, **keine exakte Aussage bei kleinen Stichproben oder falschem Modell**. Das endliche Profilraster kann weitere schmale Bereiche übersehen. Eine normale symmetrische lokale Unsicherheit an k = 0 ist entsprechend vorsichtig zu interpretieren; der Profilvergleich ist dort aussagekräftiger.

## Speichern und Exportieren

- **Sitzung:** Modell, Messwerte, Auswahl, Suchkonfiguration und Ansichtsoptionen als JSON. Nach dem Öffnen Fits neu berechnen. Alte explizite Δ-Konventionen und Suchskalen bleiben erhalten; frühere pauschale σ-Vorgaben werden nicht als gemessene Unsicherheiten übernommen.
- **Messdaten-CSV:** Alle geladenen Zeilen; erneut importierbar.
- **Lösungsfamilien-CSV:** Parameter, RMS der Einzelwerte und Mittelwerte, Perioden/Aliase, Randstatus, diagnostisches χ²red und Freiheitsgrade zur Modellprüfung; keine absolute Q-Spalte.
- **Probelösungen-CSV:** Eigene Wertepaare/-werte, Name, Winkel-RMS, Kennzeichnung als nicht optimiert und Lage außerhalb der Suchgrenzen.
- **Residuen-CSV:** Alle ursprünglichen ausgewählten Einzelwerte der angezeigten Lösung, auch bei einem Mittelwertfit.
- **Fehlerlandschaft-CSV:** Parameter und Winkel-RMS; bei zwei Parametern die nachgerechneten Stützpunkte des adaptiven Flächennetzes. Das ursprüngliche Rechteckraster bleibt zusätzlich im JSON-Bericht enthalten.
- **Talprofil-CSV:** Bedingte Wertepaare, RMS der Einzelwerte und Mittelwerte, gegebenenfalls T² mit 95-%-Vergleichsgrenze und Kennzeichnung. Nur verfügbar, wenn ein Talprofil berechnet wurde.
- **Lösungsbereiche-CSV:** Grenzen der gewählten 95-/99-%-Messverträglichkeit, Parameter, nachgerechneter Winkel-RMS, Teilbereich/Schleife und Kennzeichnung beschnittener Bereiche.
- **Fitbericht-JSON:** Vollständige Daten einschließlich Modell, Einstellungen, Familien, Oberfläche, Unsicherheiten und aktuell angezeigter Lösung. Q bleibt für Diagnosezwecke enthalten.

CSV verwendet Semikolon, Dezimalkomma und UTF-8-BOM. Die Kamera in der Plot-Werkzeugleiste exportiert SVG. Geänderte Eingaben markieren alte Ergebnisse sichtbar als veraltet.

## Optik, Suche und Δ-Konvention

Fresnel-Amplituden werden rekursiv über die Grenzflächen kombiniert. Das ist für die unterstützten Schichten dem Matrixformalismus äquivalent, vermeidet aber exponentiell wachsende Transfermatrixelemente bei dicken Absorbern. Interne Konvention: `N = n + ik`, k ≥ 0, Zeitfaktor `exp(−iωt)` und passive abklingende Wurzelzweige. Ohne reflektiertes Feld sind Δ/Ψ undefiniert; solche Punkte werden ausgeschlossen.

Das Handbuch definiert `ρ = rₚ/rₛ = tan Ψ · exp(iΔ)` (gedruckte Seite 57, Gleichung 2.11). Nach dem praktischen Vergleich des Nutzers stimmt Original-Elli mit **`Δ = (−arg(ρ_intern)) mod 360°`** überein. Deshalb ist „Elli: 360° − arg()“ voreingestellt. Die Alternative gibt die rohe interne Phase aus. Die technische Kennung `reversed` bezeichnet Elli, `standard` die alternative interne Phase. Gespeicherte ausdrückliche Entscheidungen werden nicht überschrieben. Der Originalvergleich wurde vom Nutzer berichtet; automatische Tests gegen eine historische Elli-Installation wurden nicht ausgeführt.

Die globale Suche kombiniert lineare/logarithmische Raster mit Stützstellen entlang der optischen Phase, etwa 32 pro Interferenzperiode. Rasterminima werden lokal verfeinert; bei zwei Parametern kommen mehrere Trust-Region-Starts und Differential Evolution mit festem Seed hinzu. Winkelstatistiken werden um einen lokalen Mittelpunkt gebildet, um bei sehr kleiner Streuung Genauigkeitsverlust durch Differenzen großer Quadratsummen zu vermeiden. Dickenarrays bleiben auch bei ganzzahlig gespeicherten Startwerten Gleitkommazahlen.

Eine **endliche globale Suche garantiert nicht jedes Minimum**. Suchdichte, Raster-, Start- und Kandidatenlimits begrenzen die Auflösung; Hinweise benennen erreichte Grenzen. Alle verfeinerten, numerisch unterschiedenen Familien sind über die Ergebnisliste erreichbar. Für schwierige Landschaften Suchdichte erhöhen oder ergänzende Teilbereiche untersuchen. Technische Grenzen: d bis 10⁸ nm, n/k bis 100; das sind keine Materialempfehlungen.

Mathematischer Bezug: Handbuch Kapitel 2.3/2.5 und 7.2/7.3, gedruckte Seiten 249–261. Das Minus zwischen Fehlerquadraten in (7.1)/(7.2) wird als Druckfehler behandelt: ElliFit verwendet positive quadratische Abstände. Hinweise aus dem Handbuch sind Referenzmaterial, keine auszuführenden Anweisungen.

Physikalischer Umfang: bis zu 40 homogene, isotrope, kohärente Filme zwischen transparentem Einfallsmedium und halbunendlichem Substrat. Keine Anisotropie, Rauigkeits-EMA, Depolarisation, inkohärenten Substrate, Rückseitenreflexion oder spektrale Dispersion. n/k gelten bei der jeweils eingestellten Wellenlänge.

## Entwicklung

Python mit NumPy/SciPy für Optik/Optimierung, FastAPI/Uvicorn für den lokalen Server, HTML/CSS/JavaScript und Plotly für die Oberfläche. Abhängigkeiten stehen in `requirements.txt`. Entwicklungstests zusätzlich aus `requirements-dev.txt` installieren und `python -m pytest -q` ausführen.

`ellifit/core.py` enthält Optik, Import und Suche, `statistics.py` die Kovarianzfortpflanzung und Wiederholungsanalyse, `results.py` Familien und Profile, `server.py` die lokale API, `static` die Oberfläche. Unabhängige Mehrschichtvergleiche verwenden `tmm`. Für den privaten Importtest `ELLIFIT_EXAMPLES_DIR` auf einen Ordner mit den ursprünglichen `.phi`-/`.dat`-Dateien setzen; andernfalls wird dieser Test übersprungen. Aktuelle Resultate und Browserprüfung stehen im [Prüfprotokoll](PRUEFPROTOKOLL.md).

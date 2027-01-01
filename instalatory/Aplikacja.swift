// Aplikacja na Maca: uruchamia panel z Pythonem ze środka paczki i otwiera go w przeglądarce.
// Ikona w Docku: kliknięcie otwiera panel, zamknięcie aplikacji wyłącza serwer.
import Cocoa

let adres = URL(string: "http://localhost:8790/")!
let pl = (Locale.preferredLanguages.first ?? "").hasPrefix("pl")
func t(_ p: String, _ e: String) -> String { pl ? p : e }

final class Aplikacja: NSObject, NSApplicationDelegate {
    let proces = Process()
    let wejscie = Pipe()
    var konczymy = false

    func applicationDidFinishLaunching(_ n: Notification) {
        menu()
        let p = Bundle.main.bundlePath
        if p.hasPrefix("/Volumes/") || p.contains("/AppTranslocation/") {
            komunikat(t("Najpierw przenieś program do Aplikacji", "Move the app to Applications first"),
                      t("Przeciągnij ikonę do folderu Aplikacje i otwórz ją stamtąd.", "Drag the icon to the Applications folder and open it from there."))
            return NSApp.terminate(nil)
        }
        let z = Bundle.main.resourcePath!
        proces.executableURL = URL(fileURLWithPath: z + "/python/bin/python3")
        proces.arguments = ["-s", "-B", z + "/uruchom.py", "--cicho"]
        proces.standardInput = wejscie
        proces.terminationHandler = { p in DispatchQueue.main.async { self.koniec(p.terminationStatus) } }
        do { try proces.run() } catch { koniec(5) }
    }

    func koniec(_ kod: Int32) {
        if konczymy { return }
        if kod == 4 {
            komunikat(t("Inny program używa tego adresu", "Another program is using this address"),
                      t("Zamknij program, który działa pod localhost:8790, i otwórz panel jeszcze raz.", "Close the program running at localhost:8790 and open the panel again."))
        } else if kod != 0 && kod != 3 {
            komunikat(t("Panel się nie uruchomił", "The panel did not start"),
                      t("Opis błędu jest w pliku panel.log w folderze ", "The error is described in panel.log in ") + "~/Library/Application Support/Turniejowy Asystent AI")
        }
        NSApp.terminate(nil)
    }

    func komunikat(_ tytul: String, _ opis: String) {
        NSApp.activate(ignoringOtherApps: true)
        let a = NSAlert()
        a.messageText = tytul
        a.informativeText = opis
        a.runModal()
    }

    @objc func otworz() { NSWorkspace.shared.open(adres) }

    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { otworz(); return false }

    func applicationWillTerminate(_ n: Notification) {
        konczymy = true
        try? wejscie.fileHandleForWriting.close()       // uruchom.py widzi zamknięte wejście i wyłącza serwer
        if proces.isRunning { proces.waitUntilExit() }
    }

    func menu() {
        let pasek = NSMenu(), pozycja = NSMenuItem(), m = NSMenu()
        m.addItem(withTitle: t("Otwórz panel", "Open the panel"), action: #selector(otworz), keyEquivalent: "o").target = self
        m.addItem(.separator())
        m.addItem(withTitle: t("Zakończ", "Quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        pozycja.submenu = m
        pasek.addItem(pozycja)
        NSApp.mainMenu = pasek
    }
}

let a = NSApplication.shared
let d = Aplikacja()
a.delegate = d
a.setActivationPolicy(.regular)
a.run()

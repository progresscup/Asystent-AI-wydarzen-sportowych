; Instalator Windows. Składa go zbuduj-instalatory.py: makensis -DZRODLO=... -DWYNIK=... -DWERSJA=... -DWERSJA4=... -DIKONA=...
Unicode true
!include "MUI2.nsh"
!define NAZWA "Turniejowy Asystent AI"
!define WPIS "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurniejowyAsystentAI"
Name "${NAZWA}"
OutFile "${WYNIK}"
InstallDir "$LOCALAPPDATA\Programs\${NAZWA}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "PROGRESS CUP"
VIProductVersion "${WERSJA4}"
VIAddVersionKey "ProductName" "${NAZWA}"
VIAddVersionKey "FileDescription" "${NAZWA}"
VIAddVersionKey "FileVersion" "${WERSJA}"
VIAddVersionKey "CompanyName" "Fundacja Warto Mieć Marzenia"
VIAddVersionKey "LegalCopyright" "Fundacja Warto Mieć Marzenia"
!define MUI_ICON "${IKONA}"
!define MUI_UNICON "${IKONA}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\python\pythonw.exe"
!define MUI_FINISHPAGE_RUN_PARAMETERS "-s -B $\"$INSTDIR\uruchom.py$\""
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "Ukrainian"
!insertmacro MUI_LANGUAGE "Czech"
LangString DANE ${LANG_ENGLISH} "Delete the panel data too (uploaded files, backups, connections)?"
LangString DANE ${LANG_POLISH} "Usunąć też dane panelu (wgrane pliki, kopie, podpięcia)?"
LangString DANE ${LANG_GERMAN} "Auch die Daten des Panels löschen (Dateien, Kopien, Verbindungen)?"
LangString DANE ${LANG_SPANISH} "¿Eliminar también los datos del panel (archivos, copias, conexiones)?"
LangString DANE ${LANG_FRENCH} "Supprimer aussi les données du panneau (fichiers, copies, connexions) ?"
LangString DANE ${LANG_ITALIAN} "Eliminare anche i dati del pannello (file, copie, collegamenti)?"
LangString DANE ${LANG_UKRAINIAN} "Видалити також дані панелі (файли, копії, підключення)?"
LangString DANE ${LANG_CZECH} "Smazat i data panelu (soubory, kopie, připojení)?"
LangString STARY ${LANG_ENGLISH} "Windows 10 or 11 (64-bit) is required."
LangString STARY ${LANG_POLISH} "Potrzebny jest Windows 10 albo 11 (64-bitowy)."
LangString STARY ${LANG_GERMAN} "Windows 10 oder 11 (64 Bit) ist erforderlich."
LangString STARY ${LANG_SPANISH} "Se necesita Windows 10 u 11 (64 bits)."
LangString STARY ${LANG_FRENCH} "Windows 10 ou 11 (64 bits) est requis."
LangString STARY ${LANG_ITALIAN} "È necessario Windows 10 o 11 (64 bit)."
LangString STARY ${LANG_UKRAINIAN} "Потрібна Windows 10 або 11 (64-розрядна)."
LangString STARY ${LANG_CZECH} "Je potřeba Windows 10 nebo 11 (64bitový)."
!include "x64.nsh"
!include "WinVer.nsh"

; działający panel zamyka się sam, gdy zobaczy ten plik
!macro ZAMKNIJ
  ${If} ${FileExists} "$LOCALAPPDATA\${NAZWA}\panel\*.*"
    FileOpen $0 "$LOCALAPPDATA\${NAZWA}\zakoncz" w
    FileClose $0
    Sleep 3000
    Delete "$LOCALAPPDATA\${NAZWA}\zakoncz"
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(STARY)" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Section
  !insertmacro ZAMKNIJ
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "${ZRODLO}/*"
  CreateShortCut "$SMPROGRAMS\${NAZWA}.lnk" "$INSTDIR\python\pythonw.exe" '-s -B "$INSTDIR\uruchom.py"' "$INSTDIR\ikona.ico"
  CreateShortCut "$DESKTOP\${NAZWA}.lnk" "$INSTDIR\python\pythonw.exe" '-s -B "$INSTDIR\uruchom.py"' "$INSTDIR\ikona.ico"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"
  WriteRegStr HKCU "${WPIS}" "DisplayName" "${NAZWA}"
  WriteRegStr HKCU "${WPIS}" "DisplayVersion" "${WERSJA}"
  WriteRegStr HKCU "${WPIS}" "Publisher" "Fundacja Warto Mieć Marzenia"
  WriteRegStr HKCU "${WPIS}" "DisplayIcon" "$INSTDIR\ikona.ico"
  WriteRegStr HKCU "${WPIS}" "URLInfoAbout" "https://progresscup.pl"
  WriteRegStr HKCU "${WPIS}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegStr HKCU "${WPIS}" "QuietUninstallString" '"$INSTDIR\Odinstaluj.exe" /S'
  WriteRegDWORD HKCU "${WPIS}" "NoModify" 1
  WriteRegDWORD HKCU "${WPIS}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro ZAMKNIJ
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(DANE)" /SD IDNO IDNO zostaw
    RMDir /r "$LOCALAPPDATA\${NAZWA}"
  zostaw:
  Delete "$SMPROGRAMS\${NAZWA}.lnk"
  Delete "$DESKTOP\${NAZWA}.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\${NAZWA}"
  DeleteRegKey HKCU "${WPIS}"
SectionEnd

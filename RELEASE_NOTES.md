First alpha of Cyber Launcher Repacks.

- Windows builder creates kits for Windows, Steam Deck, or both.
- English default and Spanish UI; Vortex folder autodetection and manual setup instructions.
- Official Cyberpunk artwork with credits; unofficial non-commercial fan tool.
- Export staged mods with optional deployed-winner filtering, SHA-256 validation, backup/restore installation, local ZIP mod updates and uninstall.
- Portable EXE, application Setup EXE and native Linux x64 tar.gz.

14 automated core tests pass, plus an isolated build/install/uninstall cycle using a 25-byte mod read from Vortex staging. UI launch, artwork loading, English default, Spanish switching and Vortex autodetection were checked on Windows. The real game installation was not modified; no full personal modpack is included.

Steam Deck hardware/Proton compatibility is not yet validated. Nexus login/downloads, FOMOD, RAR/7z, automatic dependency resolution and REDmod deployment are not implemented. Builds are unsigned alpha builds. See README before use.

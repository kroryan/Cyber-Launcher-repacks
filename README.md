# Cyber Launcher Repacks

An unofficial Cyberpunk 2077 modpack builder and standalone launcher. Build on Windows for **Windows, Steam Deck, or both**. No Vortex runtime is needed on the destination PC. English is the default; Spanish is available in the language selector and saved locally.

![Cyber Launcher](assets/preview.png)

## Alpha 0.1.1

- Auto-detect Vortex's default staging folder, read its game snapshot and deployment manifest for custom staging locations, and inspect Steam library paths. Manual browsing and EN/ES instructions are available for other locations.
- Scan staged mods read-only, filter and explicitly select mods. Opening the application never selects everything or creates a full repack.
- Export Vortex's deployed file winners, or reject unresolved conflicts when exporting raw staged mods. Game core archives and the game executable are blocked.
- Create a kit containing a ZIP64 `.cpr` modpack and Windows portable EXE, Linux tar.gz runtime, or both. Large payloads stay beside the executable for easier updates.
- Verify SHA-256 checksums before install. Preserve overwritten originals, journal installation, restore originals on uninstall, and refuse to remove user-modified files.
- Update one installed mod from a root-layout ZIP. Validate the replacement before touching the game, remove obsolete files, and rebuild the managed loadout while preserving original backups. Updating currently needs temporary space for both old and new loadouts.
- Convert a root-layout ZIP into an independent pack.
- Launch the Windows game executable, or request the Steam version through Steam on Linux.

**The repository and application builds contain no user mods, game files, account tokens, or Vortex state.** No full personal repack has been created.

## Run and build

Node.js 24 and npm are recommended.

```sh
npm ci
npm test
npm start
```

From Windows:

```sh
npm run build
npm run build:deck
```

Outputs in `release/`:

- `Cyber-Launcher-0.1.1-portable.exe` — portable builder / installer / launcher.
- `Cyber-Launcher-0.1.1-Setup.exe` — installs the application itself, not any modpack.
- `Cyber-Launcher-0.1.1-linux-x64.tar.gz` — native Linux x64 launcher, suitable for Steam Deck Desktop Mode testing.

The Windows Setup installer includes both player runtimes under resources/runtimes and the builder selects them automatically. Lean player runtimes do not embed more runtime copies, avoiding recursive growth. When using the standalone portable version, keep its matching Linux tar.gz beside it; a file picker is only a fallback if a runtime is missing. **The Windows builder can create either target without running Linux.** Builds are compiled locally; no GitHub Actions workflow is used.

## Create a repack later

1. Finish modding and close Vortex before exporting so files cannot change during the build.
2. Launch the builder. Check the detected staging and source game paths. If needed, Vortex → Settings → Mods → Mod Staging Folder shows the source path.
3. Scan. Select specific mods, or select deployed mods explicitly. Keep **Use deployed file winners** enabled to preserve the currently deployed conflict choices.
4. Choose a pack name, output folder, and **Windows**, **Steam Deck**, or both. Click **Create repack kit**.
5. Distribute the kit's executable/runtime, `loadout.cpr`, and README together. Check the included mods' redistribution permissions before sharing them.

The builder does not infer all dependency relationships. A selection of individual mods may require frameworks not included in that selection. Missing manually installed prerequisites must be handled before publishing a loadout.

## Install, update, uninstall

Select **Game Launcher**, choose the root containing `bin/x64/Cyberpunk2077.exe`, choose the `.cpr`, inspect, then install. A destination with `vortex.deployment.json` is rejected to avoid fighting Vortex's deployment. First use an isolated installation or purge the Vortex deployment yourself.

The `.cyber-launcher` folder holds receipts, original-file backups and recovery journals. Keep it until uninstall. Uninstall only removes recorded mod files and restores overwritten originals. If you edited a mod file after installing, uninstall stops and preserves your edit; copy it aside and restore the installed version before retrying.

To update: select the installed game folder in Game Launcher; open **Local Updates**, load the installed mods, select a mod, select its replacement ZIP, and update. A ZIP must contain game-root directories directly (`archive/`, `bin/`, `r6/`, `red4ext/`, `engine/`, `mods/`, `V2077/`). Wrapper folders, FOMOD installers, RAR and 7z are not yet supported. Unresolved file conflicts are rejected. Updates rebuild the loadout rather than guessing shared-file ownership.

If installation was interrupted, close all other launcher processes, select that game folder, and use **Recover Install**. Keep the journal and backups until recovery finishes. Updating an entire pack uses uninstall then install; only ZIP replacement of an individual managed mod is automated in this alpha.

The application Setup uninstaller removes the application. **Use Game Launcher → Uninstall Modpack to remove mods from the game.**

## Steam Deck

Create the Deck kit from Windows. Copy it to Deck; in Desktop Mode extract the Linux tar.gz, run `cyber-launcher` (mark executable if necessary), choose the installed game's folder and the `.cpr`, then install. The native Linux launcher can be added as a non-Steam game. Launching the game uses `steam://rungameid/1091500`, so the Steam version must be installed and Proton configured.

The payload format uses portable `/` paths, rejects Windows case-colliding paths and has the same checksum validation on both systems. This **does not establish that every mod works with Proton**: DLL overrides, framework versions, REDmod commands, filename case, and launch options can require separate work. GOG/Epic game launch on Linux is not automated. Hardware testing on Steam Deck is still required. Do not use `--no-sandbox` as a routine workaround.

## Current limits

- Nexus sign-in, online update detection, automatic downloads, FOMOD options, per-mod enable/disable and automatic REDmod deployment are not implemented.
- Only staged files are exported, optionally filtered through Vortex's deployment manifest. This is not a full clone of every Vortex profile or its database. Unmanaged edits and generated caches are not copied automatically.
- Runtime files are unsigned. Builds are alpha quality; verify on an isolated installation before using a complete collection.
- Packs are not cryptographically signed. Checksums detect accidental corruption, not a malicious pack author. Only install trusted packs.
- Extraction is streaming, capped at 100 GiB and 200,000 entries. More headroom and cancellation/resume are future work.

## Reuse, art and licensing

Runtime and packaging reuse maintained open-source libraries: Electron, electron-builder, yazl and yauzl. Vortex and RipperMod Manager were evaluated as references; this alpha does not copy their code. See [THIRD_PARTY.md](THIRD_PARTY.md) for sources, licenses and official artwork credits.

Source: GPL-3.0-only. Cyberpunk artwork is not GPL: it remains CD PROJEKT RED's property. This is a free, non-commercial fan project, not affiliated with CD PROJEKT RED or Nexus Mods.


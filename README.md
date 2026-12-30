# Office Tasks

A Windows program for office work. For now it prepares the Gujarati reimbursement forwarding file from a patient's scanned papers.

## Install

1. Open **Releases** on this page and download `Office-Tasks-setup.exe`.
2. Run it. Windows may say the publisher is unknown, because the program is not signed. Choose **More info**, then **Run anyway**.

## Reading the papers

Drop in any file: PDF, Word, Excel, PowerPoint, photos, TIFF scans, text or ZIP. Old `.doc` and `.xls` files open too. Files in old Gujarati fonts are turned into pages with Microsoft Office, if it is installed.

Press **How papers are read** to choose:

- **My Claude chat (free):** copy the question, attach the PDF in claude.ai, paste the answer back.
- **Claude API key** or **Gemini API key:** automatic, charged for each use. Never use a free-tier Gemini key for patient papers.
- **Fill in by hand** always works, with no internet.

## Where things are kept

Approved facts and tasks are in `office-data.json` in the program's own folder under `%APPDATA%`. API keys are encrypted by Windows. Claims are kept only if you add them to the register, `claim-register.json`, which is encrypted with your password. A forgotten password cannot be recovered.

Never add patient papers, finished files or API keys to this repository.

## Papers check and claim register

While reading, the program lists which required papers are missing. You can change that list. **Add to register** keeps the claim with its bill, amounts and status, and warns when the same bill comes twice.

## Backup

In **Teach the program**, under Backup:

- **Save backup file** makes one file with everything the program learned, your instructions, tasks and office settings.
- **Load backup file** brings it back after reinstalling or on another computer.
- **Back up automatically** keeps a fresh copy in a folder you choose, such as a pen drive.

The claim register is in the backup, still locked with its password. API keys are not. Do not upload the backup to this public page.

## Change it

`npm install`, then `npm start`. Every push to `main` tests the program, builds the installer and updates the release. Raise `version` in `package.json` for a new release.

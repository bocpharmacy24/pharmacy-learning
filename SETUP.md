# BOC Pharmacy Learning: setup (about 15 minutes)

You need two things: a **Google Sheet** that keeps everyone's scores, and a **GitHub Pages** site where staff open the library. Do Part A first, because Part B needs its link.

## Part A: the scores Sheet
1. Make a new Google Sheet, for example "BOC Pharmacy Learning – Scores".
2. Open **Extensions → Apps Script**, delete what's there, and paste in all of `Scores.gs`. Save.
3. Choose **setup** in the function list and press **Run**. Allow the permissions it asks for. This creates the **Scores** and **Summary** tabs.
4. Click **Deploy → New deployment**, choose the type **Web app**, and set:
   - Execute as: **Me**
   - Who has access: **Anyone**

   Then click Deploy and **copy the Web app URL** (it ends in `/exec`).
5. Paste that URL into a browser. It should say *"BOC Pharmacy Learning scores endpoint is running."*

## Part B: the library on GitHub Pages
1. Open `boc-learning/config.js` in a text editor and paste the URL between the quotes on the line `scoresUrl: ''`. Save the file.
2. On GitHub (the same account as Onco Companion), click **New repository**. Name it `boc-learning`, make it **Public**, and click Create.
3. Click **uploading an existing file**. Drag in everything that is *inside* the `boc-learning` folder (`index.html`, `config.js` and the `lib` and `ch01` folders, keeping the folders as they are). Then click **Commit changes**.
4. Go to **Settings → Pages**. Under Source choose **Deploy from a branch**, then **main** and **/ (root)**, and click Save.
5. After a minute or two the library is live at `https://<your-github-name>.github.io/boc-learning/`. Put this link on the pharmacy apps hub.

## Test it once
Open the link, type your name, play Lesson 1 to the end (you can tap the timeline to jump ahead), and answer the questions. The finish screen should say *"saved to the team record"*, and a new row should appear in the **Scores** tab.

## Good to know
- **Names:** staff type their own name once per phone or computer. Ask them to use the same spelling, or their staff ID, so the Summary groups their scores correctly.
- **Summary tab:** shows each person's best score, number of attempts and last attempt for each lesson.
- **Offline:** a score that can't be sent waits on the device and is sent the next time that person opens the library.
- **Who can submit:** anyone with the link can send a score. That's fine for a training record, but the Sheet itself stays private to you.
- **Changing the script later:** use **Deploy → Manage deployments → Edit → New version**, so the URL stays the same.
- **Adding a lesson:** upload its folder (`ch02/` …), then in `config.js` remove `status: 'soon'` from it and add its `href`.

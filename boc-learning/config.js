// BOC Pharmacy Learning: settings shared by the library page and every lesson.
// After deploying the Apps Script (see SETUP.md), paste its web app URL between the quotes.
// While it is empty, scores are kept on each device only and nothing is sent.
window.BOCPL = {
  scoresUrl: 'https://script.googleusercontent.com/macros/echo?user_content_key=AUkAhnTuKJJFrjAGUzmQZlPhmr1tao-TcStfUGm56GPC5lUdSwkSTThUVlvyTf398bwUNXBIoMZeChSVZnrA89DdeRJV-cMTMzIqEjR3yCwGQDPOVWWqtwhLMjc3yXjzUHOB7uV0F31rRhrs-tY9nd6ME-dR5ggJ6pRGPriWr46P8KxcQuNWq1iy__qaOKQVqG-1D__A-I-ySe58exFgbM2wqT1CHfqgBZtsPaOp0mtcGSDGM-gRYfUmetOTir_oTZYgF3d8oY4qLG7Oqu0SNZfTlFVSaWfvgA&lib=MC1M27h0OEn0nilAKtUCcm7XHGGbI1b4f',
  // The lessons in the library. Add a lesson here once its folder (ch02/ …) is uploaded; status 'soon' shows it greyed out.
  tracks: [
    { id: 'breast', title: 'Breast Cancer', colour: '#e8a0c8', blurb: 'From the first finding to the chemo order.', lessons: [
      { n: 1, title: 'The Patient Journey', sub: 'Biopsy, markers, staging, neoadjuvant vs adjuvant', minutes: 10, href: 'ch01/', sheet: 'ch01/cheatsheet.html' },
      { n: 2, title: 'HER2-Positive at the Chemo Bench', sub: 'Trastuzumab, pertuzumab, T-DM1, T-DXd', minutes: 10, status: 'soon' },
      { n: 3, title: 'Hormone-Positive Disease', sub: 'Endocrine therapy and CDK4/6 inhibitors', minutes: 10, status: 'soon' },
      { n: 4, title: 'Triple-Negative Disease', sub: 'KEYNOTE-522 and the ADCs', minutes: 10, status: 'soon' },
    ] },
    { id: 'drugs', title: 'Drug Spotlights', colour: '#86c9e8', blurb: 'One drug, five minutes: what to check before it leaves the bench.', lessons: [
      { n: 'D1', title: 'Look-alike antibodies', sub: 'Trastuzumab vs T-DM1 vs T-DXd', minutes: 5, status: 'soon' },
    ] },
  ],
};

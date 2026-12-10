export type QueryStatus = "open" | "in_progress" | "resolved" | "closed";

export type QueryCategory =
  | "technical_issue"
  | "content_feedback"
  | "volunteering_inquiry"
  | "spiritual_query"
  | "general";

export const statusColors: Record<QueryStatus, string> = {
  open: "bg-danger/5 text-danger border-danger/20 ",
  in_progress: "bg-info/5 text-info border-info/20 ",
  resolved: "bg-success/5 text-success border-success/20 ",
  closed: "bg-muted text-foreground/80 border-border ",
};

export const categoryLabels: Record<QueryCategory, string> = {
  technical_issue: "Technical Issue",
  content_feedback: "Content Feedback",
  volunteering_inquiry: "Volunteering Inquiry",
  spiritual_query: "Spiritual Query",
  general: "General Query",
};

export interface QuickAnswerTemplate {
  id: string;
  title: string;
  category: string;
  preview: string;
  content: string;
}

export const QUICK_ANSWER_TEMPLATES: QuickAnswerTemplate[] = [
  {
    id: "brahmachari-access",
    title: "Brahmachari / Aspiring Brahmachari Access",
    category: "Access & Roles",
    preview:
      "Steps to request Brahmachari / Aspiring Brahmachari access via Profile...",
    content: `Hare Krishna! Please accept our humble obeisances. All glories to Srila Prabhupada.

To request **Brahmachari** or **Aspiring Brahmachari** access on the portal, please follow these steps:

1. Go to your [Profile Page](/profile) while signed in.
2. Complete your profile details.
3. Select **Brahmachari** or **Aspiring Brahmachari** as your Ashram, fill in all required details (temple, authority/mentor details, and purpose), and click **Submit**.

Our team will review your request and provide access within **1–2 days**. You will receive an email confirmation once approved.

Ys
Media Team`,
  },
  {
    id: "lost-brahmachari-access",
    title: "Lost or Missing Brahmachari Access",
    category: "Access & Roles",
    preview:
      "Check signed-in email, verify role status on Profile, or re-submit...",
    content: `Hare Krishna! Please accept our humble obeisances.

If your Brahmachari content is not visible or shows a 404 / restricted message, please check the following:

1. Make sure you are signed in with the **same email address** that was approved for Brahmachari access.
2. Visit your [Profile Page](/profile) to verify your current role / ashram status.
3. If your role was reset or not yet approved, please complete the role request form on your Profile Page and submit it again.

If you are still facing an issue after checking these steps, please reply here with the exact link you are trying to open.

Ys
Media Team`,
  },
  {
    id: "brahmachari-training-access",
    title: "How to Access Brahmachari Training Section",
    category: "Access & Roles",
    preview:
      "Sign in with your approved account and navigate to the training section...",
    content: `Hare Krishna! Please accept our humble obeisances.

Once your **Brahmachari / Aspiring Brahmachari** role request is approved:

1. Sign in to the portal using your approved email address.
2. Open the **Brahmachari / Training** section from the main navigation menu.
3. If you don't see it immediately, please sign out and sign back in once to refresh your access permissions.

If you haven't submitted a role request yet, please visit your [Profile Page](/profile), select your Ashram, fill in the details, and submit — our team will approve it within **1–2 days**.

Ys
Media Team`,
  },
  {
    id: "download-ppts-materials",
    title: "Downloading PPTs & Study Materials",
    category: "Content & Downloads",
    preview:
      "How to locate and download attached PPTs/PDFs on a lecture page...",
    content: `Hare Krishna! Please accept our humble obeisances.

To download PPTs or study materials for a discourse:

1. Open the lecture page on the portal.
2. Look under the **Materials / Attachments** section below the audio player.
3. Click on the PPT or PDF file to open or download it.

If a specific file is missing or not downloading, please reply with the exact lecture name and we will check it right away.

Ys
Media Team`,
  },
  {
    id: "audio-playback-issue",
    title: "Audio Playback or Offline Sync Issue",
    category: "Technical",
    preview:
      "Troubleshooting steps for audio buffering, playback, or offline sync...",
    content: `Hare Krishna! Please accept our humble obeisances.

If you are experiencing audio playback or download issues, please try the following:

1. Refresh the page and ensure you have a stable internet connection.
2. If you are using the installed app/PWA, try signing out and signing back in, or clearing site cache and reloading.
3. Try opening the lecture in a different browser (such as Chrome or Safari).

If the issue continues, please reply with your device type (Android/iOS/Desktop) and the lecture title so we can investigate.

Ys
Media Team`,
  },
  {
    id: "general-under-review",
    title: "Query Received — Under Review",
    category: "General",
    preview: "Polite acknowledgement that the team is reviewing the request...",
    content: `Hare Krishna! Please accept our humble obeisances.

Thank you for reaching out. We have received your query and our team is currently reviewing it. We will get back to you with an update shortly.

Ys
Media Team`,
  },
];

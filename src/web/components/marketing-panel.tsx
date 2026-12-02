import { Bookmark, ExternalLink, Languages, Sparkles } from "lucide-react";

const CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/zamak/gkonhebhbkfoeggebiipfbblfecdbabn";

export function MarketingPanel() {
  return (
    <div className="hidden flex-col justify-center bg-muted/50 px-12 lg:flex">
      <div className="max-w-sm space-y-6">
        <div>
          <h2 className="text-2xl font-bold">Zamak</h2>
          <p className="mt-1 text-muted-foreground">
            YouTube dual subtitles for language learners
          </p>
        </div>
        <ul className="space-y-3 text-sm">
          <li className="flex items-start gap-2.5">
            <Languages className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>Dual-language captions side by side</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Bookmark className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>Bookmark words and phrases from captions</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>AI-assisted vocabulary curation</span>
          </li>
        </ul>
        <div className="pt-2">
          <a
            href={CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ExternalLink className="size-3.5" />
            Get the Chrome extension
          </a>
        </div>
      </div>
    </div>
  );
}

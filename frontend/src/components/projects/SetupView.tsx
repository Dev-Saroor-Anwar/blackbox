"use client";

import { useState } from "react";
import { button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/Card";
import { Disclosure } from "@/components/ui/Disclosure";
import { useCreateKey, useProject } from "@/hooks/useAccount";
import { useProjectId } from "@/hooks/useProjectId";

const EXAMPLE_FILE = "https://github.com/Dev-Saroor-Anwar/blackbox/blob/main/shoplite/app/blackbox.py";

export function SetupView() {
  const id = useProjectId();
  const { data: project } = useProject(id);
  const createKey = useCreateKey(id);
  const key = createKey.data?.key;
  return (
    <>
      <PageHeader title="Setup">Three steps, so Blackbox notices when your app breaks.</PageHeader>
      <ol className="space-y-4">
        <Step number={1} title="Create a key">
          <p className="text-sm leading-relaxed text-faded">
            GitHub tells us about commits and deploys, but only your running app knows when it fails. The key
            lets it report that.
          </p>
          {/* Hidden while a new key is on screen, so a stray click can't cancel it. */}
          <div className={`mt-4 ${key ? "hidden" : ""}`}>
            <button
              type="button"
              onClick={() => createKey.mutate()}
              disabled={createKey.isPending}
              className={project?.has_key ? button.secondary : button.primary}
            >
              {project?.has_key ? "Replace the key" : "Create a key"}
            </button>
            {project?.has_key && (
              <p className="mt-2 text-sm text-faded">
                You already have a key. Replacing it stops the old one straight away.
              </p>
            )}
          </div>
          {createKey.isError && (
            <p role="alert" className="mt-3 text-sm font-medium text-alarm-ink">
              The key couldn’t be created. Try again.
            </p>
          )}
          {key && (
            <div role="status" className="mt-4 rounded-lg bg-brand-soft px-4 py-4">
              <p className="text-sm font-medium">Copy it now. It is shown only once.</p>
              <CopyLine text={key} />
            </div>
          )}
        </Step>
        <Step number={2} title="Give the key to your app">
          <p className="text-sm leading-relaxed text-faded">
            Where your app is hosted, add a setting (environment variable) named{" "}
            <strong>BLACKBOX_API_KEY</strong> with the key as its value. Never put the key in your code.
          </p>
        </Step>
        <Step number={3} title="Report errors">
          <p className="text-sm leading-relaxed text-faded">
            For a Python app, copy{" "}
            <a href={EXAMPLE_FILE} className="font-medium text-brand hover:text-brand-dark">
              this ready-made file
            </a>{" "}
            and call it when an error happens.
          </p>
          <div className="mt-2">
            <Disclosure label="I use another language">
              <p className="text-sm leading-relaxed text-faded">
                Send this request each time an error happens:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-ink px-4 py-4 text-xs leading-relaxed text-white">
                {EXAMPLE}
              </pre>
              <p className="mt-3 text-sm leading-relaxed text-faded">
                The first file must be the one that raised the error, with the same path as in the repository.
                That’s how Blackbox finds the commit that caused it.
              </p>
            </Disclosure>
          </div>
        </Step>
      </ol>
    </>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <li>
      <Card className="flex gap-4 px-5 py-5">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
          {number}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="mb-1 font-semibold">{title}</h2>
          {children}
        </div>
      </Card>
    </li>
  );
}

function CopyLine({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <code className="min-w-0 font-sans text-sm break-all select-all">{text}</code>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
        className={button.secondary}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const EXAMPLE = `POST https://blackbox-api-pqtw.onrender.com/events
X-API-Key: your key
Content-Type: application/json

{
  "source": "error",
  "type": "PaymentTimeout",
  "occurred_at": "2026-12-23T10:30:00Z",
  "external_id": "any id that is different every time",
  "payload": {
    "message": "No answer from the payment provider",
    "files": ["app/payment.py", "app/main.py"],
    "endpoint": "POST /checkout"
  }
}`;

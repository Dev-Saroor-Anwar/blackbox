const LOOK = {
  bad: "bg-alarm-soft text-alarm-ink",
  good: "bg-deploy-soft text-deploy",
  neutral: "bg-paper text-faded",
};

export const Badge = ({ look, children }: { look: keyof typeof LOOK; children: React.ReactNode }) => (
  <span
    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${LOOK[look]}`}
  >
    {children}
  </span>
);

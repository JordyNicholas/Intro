import { PROFILE, type LetterDocument } from "@/lib/letter";

type LetterSheetProps = {
  letter: LetterDocument;
};

export function LetterSheet({ letter }: LetterSheetProps) {
  return (
    <article className="sheet" aria-label={PROFILE.name}>
      <header className="sheet-head">
        <div className="seal" aria-hidden="true">
          <span>JN</span>
        </div>
        <div className="sheet-id">
          <h1>{PROFILE.name}</h1>
          <p>{PROFILE.title}</p>
          <p className="sheet-contact">
            <a href={PROFILE.phoneHref}>{PROFILE.phone}</a>
            <span aria-hidden="true"> · </span>
            <a href={PROFILE.emailHref}>{PROFILE.email}</a>
            <span aria-hidden="true"> · </span>
            <span>{PROFILE.location}</span>
          </p>
          <p className="sheet-contact">
            <a href={PROFILE.linkedinHref}>{PROFILE.linkedinLabel}</a>
            <span aria-hidden="true"> · </span>
            <a href={PROFILE.githubHref}>{PROFILE.githubLabel}</a>
          </p>
        </div>
      </header>

      <p className="sheet-date">{letter.dateline}</p>
      <p className="sheet-ref">{letter.reference}</p>
      <p className="sheet-hello">{letter.salutation}</p>

      {letter.paragraphs.map((paragraph, index) => (
        <p key={index} className="sheet-p">
          {paragraph}
        </p>
      ))}

      <p className="sheet-close">{letter.close}</p>
      <div className="sheet-signoff">
        <p className="sheet-sign">{letter.signature}</p>
      </div>
    </article>
  );
}

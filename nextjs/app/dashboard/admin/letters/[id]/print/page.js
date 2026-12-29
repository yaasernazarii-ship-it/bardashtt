import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import { loadContent } from '@/lib/siteContent';
import {
  KIND_LABEL,
  DOC_TYPE_LABEL,
  STATUS_LABEL,
  PRIORITY_LABEL,
  CONFIDENTIALITY_LABEL,
  SIGN_ROLE_LABEL,
  RECIPIENT_KIND_LABEL,
  formatShamsi,
  faDigits,
} from '@/lib/letters';
import PrintButton from '@/components/PrintButton';
import Icon from '@/components/Icon';

export const metadata = { title: 'چاپ نامه' };

function SignBlock({ rows, unitLabel, toLabel, sender }) {
  if (!rows.length) return <span className="letter-print__muted">—</span>;
  return (
    <ul className="letter-print__people">
      {rows.map((r) => (
        <li key={r.id}>
          <strong>{r.name}</strong>
          {r.sub ? <span> — {r.sub}</span> : null}
          {unitLabel && r.unitName ? <span> ({r.unitName})</span> : null}
        </li>
      ))}
    </ul>
  );
}

export default async function LetterPrintPage({ params }) {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');

  const { id } = await params;
  const [letter, t] = await Promise.all([
    prisma.letter
      .findUnique({
        where: { id },
        include: {
          sourceUnit: { select: { id: true, name: true, code: true } },
          targetUnit: { select: { id: true, name: true, code: true } },
          counterparty: true,
          attachments: { orderBy: { createdAt: 'asc' }, select: { id: true, name: true, originalName: true, size: true } },
          recipients: { orderBy: { createdAt: 'asc' }, include: { unit: { select: { id: true, name: true } } } },
          signatures: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
          inReplyTo: { select: { id: true, subject: true, registerNo: true, indicatorNo: true } },
        },
      })
      .catch(() => null),
    loadContent(),
  ]);

  if (!letter) notFound();

  const orgName = t('letters.orgName');
  const orgUnitLine = t('letters.orgUnitLine');
  const letterhead = t('letters.letterhead');
  const footer = t('letters.footer');
  const website = t('letters.website');
  const phone = t('letters.phone');
  const email = t('letters.email');
  const address = t('letters.address');

  const toRows = letter.recipients.filter((r) => r.kind === 'to');
  const ccRows = letter.recipients.filter((r) => r.kind === 'cc');

  const recipientText = [
    letter.recipientName,
    [letter.recipientTitle, letter.recipientOrg].filter(Boolean).join('، '),
  ].filter(Boolean).join(' — ');
  const senderText = [
    letter.senderName,
    [letter.senderTitle, letter.senderOrg].filter(Boolean).join('، '),
  ].filter(Boolean).join(' — ');

  const numbers = [
    letter.registerNo ? ['شماره ثبت', letter.registerNo] : null,
    letter.indicatorNo ? ['شماره اندیکاتور', letter.indicatorNo] : null,
    letter.letterNo ? ['شماره نامه', letter.letterNo] : null,
    letter.archiveNo ? ['شماره بایگانی', letter.archiveNo] : null,
  ].filter(Boolean);

  const dates = [
    letter.letterDate ? ['تاریخ نامه', formatShamsi(letter.letterDate)] : null,
    letter.receivedDate ? ['تاریخ دریافت/ثبت', formatShamsi(letter.receivedDate)] : null,
    letter.dueDate ? ['مهلت اقدام', formatShamsi(letter.dueDate)] : null,
  ].filter(Boolean);

  return (
    <div className="letter-print">
      <div className="letter-print__toolbar">
        <Link href={`/dashboard/admin/letters/${letter.id}`} className="btn btn--outline btn--sm">
          <Icon name="arrowLeft" size={14} /> بازگشت به نامه
        </Link>
        <PrintButton />
      </div>

      <article className="letter-print__sheet" dir="rtl">
        <header className="letter-print__head">
          <div className="letter-print__brand">
            <div className="letter-print__org">{orgName}</div>
            {orgUnitLine ? <div className="letter-print__org-unit">{orgUnitLine}</div> : null}
          </div>
          <div className="letter-print__contact">
            {address ? <span>{address}</span> : null}
            {phone ? <span>تلفن: {faDigits(phone)}</span> : null}
            {email ? <span>{email}</span> : null}
            {website ? <span>{website}</span> : null}
          </div>
        </header>
        {letterhead ? <div className="letter-print__letterhead">{letterhead}</div> : null}
        <div className="letter-print__rule" />

        <section className="letter-print__meta">
          <div>
            <span className="letter-print__badge">{KIND_LABEL[letter.kind] || letter.kind}</span>
            {letter.docType && letter.docType !== 'letter' ? (
              <span className="letter-print__badge">{DOC_TYPE_LABEL[letter.docType] || letter.docType}</span>
            ) : null}
            {letter.priority && letter.priority !== 'normal' ? (
              <span className="letter-print__badge letter-print__badge--warn">اولویت: {PRIORITY_LABEL[letter.priority] || letter.priority}</span>
            ) : null}
            {letter.confidentiality && letter.confidentiality !== 'normal' ? (
              <span className="letter-print__badge letter-print__badge--warn">{CONFIDENTIALITY_LABEL[letter.confidentiality] || letter.confidentiality}</span>
            ) : null}
            {letter.status ? <span className="letter-print__badge">{STATUS_LABEL[letter.status] || letter.status}</span> : null}
          </div>
          <div className="letter-print__nums">
            {numbers.map(([label, value]) => (
              <div key={label}><span>{label}:</span> <strong>{faDigits(value)}</strong></div>
            ))}
            {dates.map(([label, value]) => (
              <div key={label}><span>{label}:</span> <strong>{faDigits(value)}</strong></div>
            ))}
          </div>
        </section>

        <table className="letter-print__parties">
          <tbody>
            <tr>
              <th>فرستنده</th>
              <td>
                {senderText || letter.sourceUnit?.name || letter.counterparty?.name || '—'}
                {letter.sourceUnit && senderText ? <span> ({letter.sourceUnit.name})</span> : null}
              </td>
            </tr>
            <tr>
              <th>گیرنده</th>
              <td>
                {recipientText || letter.targetUnit?.name || '—'}
                {letter.targetUnit && recipientText ? <span> ({letter.targetUnit.name})</span> : null}
              </td>
            </tr>
            {letter.counterparty ? (
              <tr>
                <th>طرف مکاتبه</th>
                <td>{letter.counterparty.name}{letter.counterparty.representative ? ` — ${letter.counterparty.representative}` : ''}</td>
              </tr>
            ) : null}
            {toRows.length ? (
              <tr>
                <th>گیرندگان داخلی</th>
                <td>
                  <SignBlock rows={toRows.map((r) => ({ id: r.id, name: r.userName || r.unit?.name || '—', unitName: r.userName ? r.unit?.name : '' }))} />
                </td>
              </tr>
            ) : null}
            {ccRows.length ? (
              <tr>
                <th>رونوشت</th>
                <td>
                  <SignBlock rows={ccRows.map((r) => ({ id: r.id, name: r.userName || r.unit?.name || '—', unitName: r.userName ? r.unit?.name : '' }))} />
                </td>
              </tr>
            ) : null}
            {letter.inReplyTo ? (
              <tr>
                <th>در پاسخ به</th>
                <td>
                  {letter.inReplyTo.subject}
                  {letter.inReplyTo.registerNo ? ` — شماره ثبت ${faDigits(letter.inReplyTo.registerNo)}` : ''}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <h1 className="letter-print__subject">{letter.subject}</h1>

        {letter.summary ? (
          <p className="letter-print__summary"><strong>خلاصه:</strong> {letter.summary}</p>
        ) : null}

        <div className="letter-print__body">{letter.body || ''}</div>

        {letter.attachments.length ? (
          <div className="letter-print__attachments">
            <strong>پیوست‌ها:</strong>
            <ol>
              {letter.attachments.map((a) => (
                <li key={a.id}>{a.name}{a.originalName && a.originalName !== a.name ? ` (${a.originalName})` : ''}</li>
              ))}
            </ol>
          </div>
        ) : null}

        {letter.signatures.length ? (
          <section className="letter-print__signs">
            {letter.signatures.map((s) => (
              <div key={s.id} className="letter-print__sign">
                <div className="letter-print__sign-role">
                  {SIGN_ROLE_LABEL[s.role] || s.role}
                  {s.status === 'signed' ? ' — امضا شد' : s.status === 'rejected' ? ' — رد شد' : ' — در انتظار امضا'}
                </div>
                <div className="letter-print__sign-name">{s.userName || '—'}</div>
                {s.title ? <div className="letter-print__sign-title">{s.title}</div> : null}
                {s.signedAt ? <div className="letter-print__sign-date">{faDigits(formatShamsi(s.signedAt))}</div> : null}
                {s.comment ? <div className="letter-print__sign-comment">«{s.comment}»</div> : null}
                <div className="letter-print__sign-line" />
              </div>
            ))}
          </section>
        ) : null}

        <footer className="letter-print__foot">
          {footer ? <div>{footer}</div> : null}
          <div className="letter-print__foot-row">
            <span>{orgName}</span>
            <span>{[phone ? `تلفن: ${faDigits(phone)}` : '', email, website].filter(Boolean).join(' | ')}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}

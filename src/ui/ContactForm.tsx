import { useRef, useState, type FormEvent } from 'react';
import { LIMITS, normalize, validate, type ContactErrors, type ContactField, type ContactResponse } from '../lib/contact';
import { sound } from '../lib/audio';

type Phase = 'idle' | 'sending' | 'sent' | 'failed';

const FIELDS: { id: ContactField; label: string; placeholder: string; max: number; type?: string; multiline?: boolean }[] = [
  { id: 'email', label: 'EMAIL', placeholder: 'Enter your email address', max: LIMITS.email, type: 'email' },
  { id: 'subject', label: 'SUBJECT', placeholder: 'What is this message about?', max: LIMITS.subject },
  { id: 'description', label: 'DESCRIPTION', placeholder: 'Write your message here...', max: LIMITS.description, multiline: true },
];

/**
 * Contact form. Validates in the browser for instant feedback; the server validates again and is
 * the only place that knows the recipient. "Sent" is shown only when the server confirms that the
 * email provider accepted the message.
 */
export function ContactForm() {
  const [values, setValues] = useState<Record<ContactField, string>>({ email: '', subject: '', description: '' });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [phase, setPhase] = useState<Phase>('idle');
  const startedAt = useRef(Date.now());
  const honeypot = useRef<HTMLInputElement>(null);
  const inflight = useRef(false);
  const refs = useRef<Partial<Record<ContactField, HTMLInputElement | HTMLTextAreaElement | null>>>({});

  const check = (v = values) => validate(normalize(v));

  const onChange = (id: ContactField, v: string) => {
    const next = { ...values, [id]: v };
    setValues(next);
    if (touched[id] || errors[id]) setErrors((e) => ({ ...e, [id]: check(next)[id] }));
    if (phase === 'sent' || phase === 'failed') setPhase('idle');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (inflight.current) return; // no duplicate submissions
    const input = normalize(values);
    const errs = validate(input);
    setTouched({ email: true, subject: true, description: true });
    setErrors(errs);
    const first = (Object.keys(errs) as ContactField[])[0];
    if (first) {
      refs.current[first]?.focus();
      return;
    }
    inflight.current = true;
    setPhase('sending');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, website: honeypot.current?.value ?? '', startedAt: startedAt.current }),
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json().catch(() => null)) as ContactResponse | null;
      if (res.ok && data?.ok === true) {
        setPhase('sent');
        setValues({ email: '', subject: '', description: '' });
        setTouched({});
        sound.tick();
      } else if (data && !data.ok && data.error === 'validation') {
        setErrors(data.fields);
        setPhase('idle');
      } else {
        setPhase('failed');
      }
    } catch {
      setPhase('failed');
    } finally {
      inflight.current = false;
    }
  };

  const sending = phase === 'sending';
  return (
    <form className={`cform is-${phase}`} onSubmit={onSubmit} noValidate data-ui aria-busy={sending}>
      {FIELDS.map((f) => {
        const err = touched[f.id] || errors[f.id] ? errors[f.id] : undefined;
        const common = {
          id: `cf-${f.id}`,
          name: f.id,
          placeholder: f.placeholder,
          value: values[f.id],
          maxLength: f.max,
          disabled: sending,
          'aria-invalid': err ? true : undefined,
          'aria-describedby': err ? `cf-${f.id}-err` : undefined,
          onChange: (e: { target: { value: string } }) => onChange(f.id, e.target.value),
          onBlur: () => {
            setTouched((t) => ({ ...t, [f.id]: true }));
            setErrors((e) => ({ ...e, [f.id]: check()[f.id] }));
          },
        };
        return (
          <div className={`cform__field cform__field--${f.id} ${err ? 'has-error' : ''}`} key={f.id}>
            <label htmlFor={`cf-${f.id}`} className="mono">
              {f.label}
            </label>
            {f.multiline ? (
              <textarea {...common} rows={5} ref={(el) => void (refs.current[f.id] = el)} />
            ) : (
              <input
                {...common}
                type={f.type ?? 'text'}
                autoComplete={f.id === 'email' ? 'email' : 'off'}
                inputMode={f.id === 'email' ? 'email' : undefined}
                ref={(el) => void (refs.current[f.id] = el)}
              />
            )}
            <span className="cform__line" aria-hidden />
            {f.multiline && (
              <span className="cform__count mono" aria-hidden>
                {values.description.trim().length} / {LIMITS.description}
              </span>
            )}
            <p className="cform__error" id={`cf-${f.id}-err`} role={err ? 'alert' : undefined}>
              {err}
            </p>
          </div>
        );
      })}

      {/* hidden from people, tempting for bots */}
      <div className="cform__hp" aria-hidden>
        <label htmlFor="cf-website">Website</label>
        <input id="cf-website" name="website" type="text" tabIndex={-1} autoComplete="off" ref={honeypot} />
      </div>

      <div className="cform__actions">
        <button type="submit" className="cform__submit" disabled={sending} onMouseEnter={() => sound.tick()}>
          <span>{sending ? 'SENDING…' : 'SEND MESSAGE'}</span>
          <i aria-hidden>{sending ? '' : '→'}</i>
        </button>
        <div className="cform__status" role="status" aria-live="polite">
          {phase === 'sent' && (
            <p className="cform__msg is-ok">
              <strong>MESSAGE SENT SUCCESSFULLY</strong>
              <span>Your message has been sent. Thank you for contacting me.</span>
            </p>
          )}
          {phase === 'failed' && (
            <p className="cform__msg is-fail">
              <strong>MESSAGE COULD NOT BE SENT</strong>
              <span>Something went wrong. Please try again later.</span>
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

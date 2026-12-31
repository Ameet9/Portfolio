import { useRef, useState } from 'react';
import { button, input, muted } from '../ui';
import { Slider } from './controls';

const EPOCH = 1288834974657n;

export const base62Digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function toBase62(value: bigint) {
  const steps: { value: bigint; quotient: bigint; remainder: number }[] = [];
  let rest = value;
  do {
    const remainder = Number(rest % 62n);
    steps.push({ value: rest, quotient: rest / 62n, remainder });
    rest /= 62n;
  } while (rest > 0n);
  const code = steps
    .map((s) => base62Digits[s.remainder])
    .reverse()
    .join('');
  return { code, steps };
}

export function Base62Widget() {
  const [text, setText] = useState('11157');
  const valid = /^\d{1,19}$/.test(text);
  const result = valid ? toBase62(BigInt(text)) : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="block mb-1">Unique id</span>
          <input
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value.trim())}
            className={input}
          />
        </label>
        <button type="button" className={button} onClick={() => setText('2009215674938')}>
          2009215674938
        </button>
      </div>
      {result ? (
        <>
          <p className="text-lg" aria-live="polite">
            tinyurl.com/<strong>{result.code}</strong>
          </p>
          <table className="text-sm tabular-nums">
            <thead>
              <tr className="text-left">
                <th className="pr-4">Divide by 62</th>
                <th className="pr-4">Quotient</th>
                <th className="pr-4">Remainder</th>
                <th>Character</th>
              </tr>
            </thead>
            <tbody>
              {result.steps.map((s) => (
                <tr key={String(s.value)}>
                  <td className="pr-4">{String(s.value)}</td>
                  <td className="pr-4">{String(s.quotient)}</td>
                  <td className="pr-4">{s.remainder}</td>
                  <td className="font-bold">{base62Digits[s.remainder]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`text-sm ${muted}`}>Read the characters from bottom to top.</p>
        </>
      ) : (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          Enter a whole number with up to 19 digits.
        </p>
      )}
    </div>
  );
}

export function decodeSnowflake(id: bigint) {
  return {
    time: new Date(Number((id >> 22n) + EPOCH)),
    datacenter: Number((id >> 17n) & 31n),
    machine: Number((id >> 12n) & 31n),
    sequence: Number(id & 4095n),
  };
}

export function SnowflakeWidget() {
  const [datacenter, setDatacenter] = useState(10);
  const [machine, setMachine] = useState(12);
  const [ids, setIds] = useState<string[]>([]);
  const [text, setText] = useState('');
  const last = useRef({ time: 0n, sequence: 0n });

  const generate = (amount: number) => {
    const made: string[] = [];
    for (let i = 0; i < amount; i++) {
      let now = BigInt(Date.now());
      // Never go back in time, and move on when all 4,096 values are used.
      if (now < last.current.time) now = last.current.time;
      let sequence = now === last.current.time ? last.current.sequence + 1n : 0n;
      if (sequence > 4095n) {
        now += 1n;
        sequence = 0n;
      }
      last.current = { time: now, sequence };
      const id =
        ((now - EPOCH) << 22n) | (BigInt(datacenter) << 17n) | (BigInt(machine) << 12n) | sequence;
      made.push(String(id));
    }
    setIds(made);
    setText(made[made.length - 1]);
  };

  const valid = /^\d{1,19}$/.test(text) && BigInt(text) < 1n << 63n;
  const decoded = valid ? decodeSnowflake(BigInt(text)) : null;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <Slider
          label="Datacenter ID"
          value={datacenter}
          min={0}
          max={31}
          onChange={setDatacenter}
        />
        <Slider label="Machine ID" value={machine} min={0} max={31} onChange={setMachine} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => generate(1)}>
            Generate one
          </button>
          <button type="button" className={button} onClick={() => generate(5)}>
            Generate five at once
          </button>
        </div>
        <ul className="text-sm tabular-nums">
          {ids.map((id) => (
            <li key={id}>
              <button
                type="button"
                className="hover:underline cursor-pointer py-0.5"
                onClick={() => setText(id)}
              >
                {id}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-3">
        <label className="text-sm block">
          <span className="block mb-1">Decode an id</span>
          <input
            inputMode="numeric"
            value={text}
            placeholder="Paste a Snowflake id"
            onChange={(e) => setText(e.target.value.trim())}
            className={`${input} w-full`}
          />
        </label>
        {decoded ? (
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-1" aria-live="polite">
            <dt className={muted}>Time</dt>
            <dd>{decoded.time.toISOString().replace('T', ' ').replace('Z', ' UTC')}</dd>
            <dt className={muted}>Datacenter</dt>
            <dd>{decoded.datacenter}</dd>
            <dt className={muted}>Machine</dt>
            <dd>{decoded.machine}</dd>
            <dt className={muted}>Sequence</dt>
            <dd>{decoded.sequence}</dd>
          </dl>
        ) : (
          text && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              Enter a positive number that fits in 63 bits.
            </p>
          )
        )}
      </div>
    </div>
  );
}

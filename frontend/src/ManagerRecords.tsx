import { useEffect, useState, type FormEvent } from "react";
import { managerRequest } from "./OperationsPlanning";

type Rule = { id: number; reward_name: string; visits: number };
type Account = {
  rule: Rule[];
  unused: number[];
  history: { reward_name: string; visits: number; redeemed_at: string }[];
};
type Close = {
  close_date: string;
  counted: number;
  recorded: number;
  variance: number;
  manager_name: string;
  explanation: string;
};
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Dhaka" }).format(
    new Date(),
  );

export function Rewards({
  adminKey,
  onGuest
}: {
  adminKey: string;
  onGuest?: (phone: string) => void;
}) {
  const [rule, setRule] = useState<Rule>();
  type Eligible = {
    name: string;
    phone: string;
    visits: number;
    rewards: number;
  };

  const [eligible, setEligible] = useState<Eligible[]>();
  const [search, setSearch] = useState("");

  const matches = eligible?.filter(g =>
    (g.name + " " + g.phone)
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  const [account, setAccount] = useState<Account>();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const c = new AbortController();
    managerRequest<Rule[]>(adminKey, "records/reward-rule", undefined, c.signal)
      .then((r) => setRule(r[0]))
      .catch((e) => {
        if (!c.signal.aborted) setMessage(String(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setInitializing(false);
      });
    return () => c.abort();
  }, [adminKey]);
  async function loadEligible() {
    setEligible(
      await managerRequest<Eligible[]>(
        adminKey,
        "records/eligible"
      )
    );
  }

  async function act(run: () => Promise<void>) {
    setEligible(undefined);
    setBusy(true);
    setMessage("");
    try {
      await run();
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function lookup(selected = phone) {
    const result = await managerRequest<Account>(adminKey, "records/guest", {
      phone: selected,
    });
    setAccount(result);
    setRule(result.rule[0]);
  }
  function configure(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    void act(async () => {
      await managerRequest(adminKey, "records/reward-rule", {
        reward: fields.get("reward"),
        visits: Number(fields.get("visits")),
      });
      setAccount(undefined);
      setRule(
        (await managerRequest<Rule[]>(adminKey, "records/reward-rule"))[0],
      );
      setMessage("Reward rule saved.");
    });
  }
  return (
    <section className="ops-record">
      <h3>Visit rewards</h3>
      <p>
        {rule
          ? rule.reward_name +
            " · " +
            rule.visits +
            " attended visits per reward"
          : "Configure a reward to start redemptions."}
      </p>
      <details>
        <summary>Guests with earned rewards</summary>

        <button
          type="button"
          disabled={busy || initializing}
          onClick={() => void act(loadEligible)}
        >
          {eligible
            ? "Refresh eligible guests"
            : "Show eligible guests"}
        </button>

        {matches && (
          <>
            <p>
              <strong>{eligible?.length}</strong> eligible guests
            </p>

            <label>
              Search by name or phone
              <input
                type="search"
                value={search}
                placeholder="Customer name or phone"
                onChange={e => setSearch(e.target.value)}
              />
            </label>

            {!matches.length && (
              <p>
                No matching guests with enough unused visits.
              </p>
            )}

            <div className="ops-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Unused visits</th>
                    <th>Rewards</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {matches.map(g => (
                    <tr key={g.phone}>
                      <td>
                        <strong>{g.name}</strong>
                        <br />
                        {g.phone}
                      </td>

                      <td>{g.visits}</td>

                      <td>
                        <strong>{g.rewards}</strong>
                      </td>

                      <td>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setAccount(undefined);
                            setPhone(g.phone); onGuest?.(g.phone);
                            void act(() => lookup(g.phone));
                          }}
                        >
                          Review guest
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </details>

      <details>
        <summary>Configure reward</summary>
        <form onSubmit={configure}>
          <label>
            Reward
            <input name="reward" maxLength={100} required />
          </label>
          <label>
            Visits required
            <input name="visits" type="number" min="1" max="10000" required />
          </label>
          <button disabled={busy || initializing}>Save rule</button>
        </form>
      </details>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onGuest?.(phone);
          void act(lookup);
        }}
      >
        <label>
          Booking phone
          <input
            type="tel"
            required
            value={phone}
            disabled={busy || initializing}
            onChange={(e) => {
              setPhone(e.target.value); onGuest?.("");
              setAccount(undefined);
            }}
          />
        </label>
        <button disabled={busy || initializing}>
          Find guest
        </button>

        {phone && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPhone("");
              setAccount(undefined);
              setMessage("");
              onGuest?.("");
            }}
          >
            Clear guest
          </button>
        )}
      </form>
      {account && (
        <>
          <p>{account.unused.length} unspent attended visits</p>
          {rule && account.unused.length >= rule.visits && (
            <button
              disabled={busy || initializing}
              onClick={() =>
                void act(async () => {
                  await managerRequest(adminKey, "records/redeem", {
                    phone,
                    ruleId: rule.id,
                    firstVisit: account.unused[0],
                  });
                  await lookup();
                  setMessage("Reward redeemed.");
                })
              }
            >
              Redeem {rule.reward_name}
            </button>
          )}
          {account.history.map((r, i) => (
            <p key={i}>
              {r.reward_name} · {r.visits} visits ·{" "}
              {new Date(r.redeemed_at).toLocaleString("en-BD", {
                timeZone: "Asia/Dhaka",
              })}
            </p>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}

export function CashCloses({ adminKey }: { adminKey: string }) {
  const [history, setHistory] = useState<Close[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [initializing, setInitializing] = useState(true);
  useEffect(() => {
    const c = new AbortController();
    managerRequest<Close[]>(adminKey, "records/closes", undefined, c.signal)
      .then(setHistory)
      .catch((e) => {
        if (!c.signal.aborted) setMessage(String(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setInitializing(false);
      });
    return () => c.abort();
  }, [adminKey]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      await managerRequest(
        adminKey,
        "records/closes",
        Object.fromEntries(form),
      );
      setHistory(await managerRequest<Close[]>(adminKey, "records/closes"));
      setMessage("Daily close saved.");
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ops-record">
      <h3>Daily cash close</h3>
      <form onSubmit={save}>
        <label>
          Dhaka business date
          <input
            name="date"
            type="date"
            defaultValue={today()}
            max={today()}
            required
          />
        </label>
        <label>
          Counted sales cash (৳)
          <input name="counted" type="number" min="0" step=".01" required />
        </label>
        <label>
          Closed by
          <input name="manager" maxLength={100} required />
        </label>
        <label>
          Variance explanation
          <input name="explanation" maxLength={500} />
        </label>
        <button disabled={busy || initializing}>Save daily close</button>
      </form>
      <p>
        Each business date can be closed once. The recorded amount is a snapshot
        of that day’s paid cash sales.
      </p>
      <p role="status">{message}</p>
      <details>
        <summary>Close history ({history.length})</summary>
        {history.map((r) => (
          <p key={r.close_date}>
            <strong>{r.close_date}</strong> · Recorded ৳{r.recorded} · Counted ৳
            {r.counted} · Difference ৳{r.variance} · {r.manager_name}{" "}
            {r.explanation}
          </p>
        ))}
      </details>
    </section>
  );
}

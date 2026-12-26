"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, Landmark, Wallet } from "lucide-react";
import { DropdownSelect } from "@/components/ui/Dropdown";
import { toast } from "@/lib/toast";
import { FormModal } from "@/components/ui/FormModal";
import { formatMinor, getCurrencyPreset, parseMajorToMinor } from "@/lib/currency";
import { currentLocalDateISO, isValidISODate } from "@/lib/dates";
import { paymentMethodLabel } from "@/lib/payment-methods";
import { formatFundLocationLabel, resolveHolderDisplay } from "@/lib/validation";
import { AccountCombobox, type SavedAccountOption } from "@/components/outing/AccountCombobox";
import { HolderPicker, EMPTY_HOLDER, type HolderValue } from "@/components/outing/HolderPicker";
import { saveContribution, saveFundAccount } from "@/app/outings/[id]/actions";
import type {
  Contribution,
  CurrencyCode,
  MemberStanding,
  OutingFundAccount,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";

export function ContributionModal({
  open,
  onOpenChange,
  outingId,
  currencyCode,
  members,
  standings,
  potCashRemainingCents,
  fundAccounts = [],
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outingId: string;
  currencyCode: CurrencyCode;
  members: OutingMember[];
  standings: MemberStanding[];
  potCashRemainingCents: number;
  fundAccounts?: OutingFundAccount[];
  existing?: Contribution | null;
}) {
  const preset = getCurrencyPreset(currencyCode);
  const isEdit = Boolean(existing);
  const router = useRouter();

  const [memberId, setMemberId] = useState(existing?.member_id ?? members[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(existing?.payment_method ?? "GCash");
  const [destination, setDestination] = useState(existing?.destination ?? "");
  const [fundAccountId, setFundAccountId] = useState<string | null>(
    existing?.fund_account_id ?? null
  );
  const [holder, setHolder] = useState<HolderValue>(() => ({
    holder_member_id: existing?.holder_member_id ?? null,
    holder_name: existing?.holder_name ?? null,
  }));
  const [date, setDate] = useState(existing?.contributed_at ?? currentLocalDateISO());
  const [note, setNote] = useState(existing?.note ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [newAccountLabel, setNewAccountLabel] = useState("");
  const [newAccountHolder, setNewAccountHolder] = useState<HolderValue>(EMPTY_HOLDER);
  const [accountPending, setAccountPending] = useState(false);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setMemberId(existing?.member_id ?? members[0]?.id ?? "");
      setAmount(existing ? String(existing.amount_cents / preset.scale) : "");
      setMethod(existing?.payment_method ?? "GCash");
      setDestination(existing?.destination ?? "");
      setFundAccountId(existing?.fund_account_id ?? null);
      setHolder({
        holder_member_id: existing?.holder_member_id ?? null,
        holder_name: existing?.holder_name ?? null,
      });
      setDate(existing?.contributed_at ?? currentLocalDateISO());
      setNote(existing?.note ?? "");
      setError(null);
      setAddAccountOpen(false);
      setNewAccountLabel("");
      setNewAccountHolder(EMPTY_HOLDER);
    }
  }

  const standing = standings.find((s) => s.member.id === memberId);

  const parsed = parseMajorToMinor(amount, currencyCode);
  const amountMinor = parsed ?? 0;

  // Edit mode: baseline subtracts the previous contribution amount.
  const baselinePot = potCashRemainingCents - (existing?.amount_cents ?? 0);
  const potAfter = baselinePot + amountMinor;

  const memberNetAfter =
    standing && parsed !== null
      ? standing.net_balance_cents + (existing && standing.member.id === existing.member_id ? -existing.amount_cents : 0) + amountMinor
      : null;

  function standingHelper() {
    if (!standing) return null;
    const net = standing.net_balance_cents;
    if (net === 0) return { text: "Settled", cls: "text-positive" };
    if (net > 0) return { text: `Refund ${formatMinor(net, currencyCode)}`, cls: "text-positive" };
    return { text: `Owes ${formatMinor(-net, currencyCode)}`, cls: "text-warning" };
  }

  const helper = standingHelper();
  const owesAmount = standing && standing.net_balance_cents < 0 ? -standing.net_balance_cents : 0;

  const membersById = new Map(members.map((m) => [m.id, m]));
  const holderLabel = resolveHolderDisplay(holder, membersById)?.label ?? null;
  const flowDestination = destination.trim();
  const flowParts = [
    holderLabel ? `Held by ${holderLabel}` : null,
    flowDestination ? (holderLabel ? `in ${flowDestination}` : `Held in ${flowDestination}`) : null,
  ].filter(Boolean);
  const flowSummary = `Via ${paymentMethodLabel(method)}${flowParts.length ? ` → ${flowParts.join(" ")}` : ""}`;

  const savedAccountOptions: SavedAccountOption[] = fundAccounts.map((account) => {
    const accountHolder = resolveHolderDisplay(account, membersById)?.label ?? null;
    return {
      accountId: account.id,
      label: formatFundLocationLabel(account.account_label, accountHolder) || account.account_label,
      value: account.account_label,
    };
  });

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    const label = newAccountLabel.trim();
    if (!label || accountPending) return;
    setAccountPending(true);
    const res = await saveFundAccount({
      outing_id: outingId,
      account_label: label,
      holder_member_id: newAccountHolder.holder_member_id,
      holder_name: newAccountHolder.holder_name,
    });
    setAccountPending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${res.account.account_label} account added.`);
    setFundAccountId(res.account.id);
    setDestination(res.account.account_label);
    setAddAccountOpen(false);
    setNewAccountLabel("");
    setNewAccountHolder(EMPTY_HOLDER);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!memberId) { setError("Select a member."); return; }
    if (parsed === null || parsed <= 0) { setError("Enter a valid amount greater than zero."); return; }
    if (!method.trim()) { setError("Select a payment method."); return; }
    if (!destination.trim() && !fundAccountId) { setError("Select a destination."); return; }
    if (!isValidISODate(date)) { setError("Pick a valid date."); return; }

    setPending(true);
    const res = await saveContribution({
      outing_id: outingId,
      contribution_id: existing?.id ?? null,
      member_id: memberId,
      amount_input: amount,
      currency_code: currencyCode,
      payment_method: method.trim(),
      destination: destination.trim() || null,
      fund_account_id: fundAccountId,
      holder_member_id: holder.holder_member_id,
      holder_name: holder.holder_name,
      note: note || undefined,
      contributed_at: date,
    });
    setPending(false);
    if (!res.ok) { setError(res.error); return; }
    toast.success(isEdit ? "Contribution updated." : "Contribution added.");
    onOpenChange(false);
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Contribution" : "Add Contribution"}
      footer={
        <form onSubmit={handleSubmit} className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-1/3 h-[44px] px-md rounded-md bg-surface border border-outline text-on-surface flex items-center justify-center transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <span className="font-body text-body-sm font-semibold">Cancel</span>
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex-1 h-[44px] px-md rounded-md bg-primary text-surface flex items-center justify-center transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            <span className="font-body text-body-sm font-semibold">
              {pending ? "Saving…" : isEdit ? "Save Changes" : "Save Contribution"}
            </span>
          </button>
        </form>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        {/* Member selector */}
        <div className="flex flex-col gap-xs">
          <label id="contribution-member-label" htmlFor="contribution-member" className="font-label text-label-md text-on-surface-muted">Member</label>
          <DropdownSelect
            id="contribution-member"
            value={memberId}
            onChange={setMemberId}
            options={members.map((m) => ({ value: m.id, label: m.name }))}
            ariaLabelledBy="contribution-member-label"
            size="md"
          />
          {standing && (
            <p className="font-label text-label-sm text-on-surface-muted tabular-nums">
              In {formatMinor(standing.contributed_cents, currencyCode)} · Share{" "}
              {formatMinor(standing.total_share_cents, currencyCode)} ·{" "}
              <span className={cn("font-semibold", helper?.cls)}>{helper?.text}</span>
            </p>
          )}
        </div>

        {/* Amount */}
        <div className="flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <label htmlFor="contrib-amount" className="font-label text-label-md text-on-surface-muted">
              Amount
            </label>
            {owesAmount > 0 && (
              <button
                type="button"
                onClick={() => setAmount((owesAmount / preset.scale).toString())}
                className="text-accent hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-xs"
              >
                <span className="font-label text-label-md font-semibold tabular-nums">
                  Fill owed ({formatMinor(owesAmount, currencyCode)})
                </span>
              </button>
            )}
          </div>
          <div className="bg-surface border border-input-border rounded-md px-md py-sm flex items-center justify-between gap-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
            <span className="font-headline text-headline-md text-on-surface-muted select-none">{preset.symbol}</span>
            <input
              id="contrib-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full text-right font-display text-display-lg text-on-surface tabular-nums bg-transparent border-0 p-0 focus:ring-0 focus:outline-none"
            />
          </div>
        </div>

        {/* Payment method */}
        <div className="flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <label id="contribution-method-label" className="font-label text-label-md text-on-surface-muted">
              Payment method
            </label>
            <span className="font-label text-label-sm text-on-surface-muted">How it was sent</span>
          </div>
          <AccountCombobox
            id="contribution-method"
            value={method}
            onChange={setMethod}
            icon={Wallet}
            placeholder="Select payment method…"
            ariaLabelledBy="contribution-method-label"
          />
        </div>

        {/* Money holder */}
        <div className="flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <label id="contribution-holder-label" className="font-label text-label-md text-on-surface-muted">
              Money holder
            </label>
            <span className="font-label text-label-sm text-on-surface-muted">Who receives &amp; holds funds</span>
          </div>
          <HolderPicker
            id="contribution-holder"
            members={members}
            value={holder}
            onChange={setHolder}
            ariaLabelledBy="contribution-holder-label"
          />
        </div>

        {/* Destination */}
        <div className="flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <label id="contribution-destination-label" className="font-label text-label-md text-on-surface-muted">
              Destination
            </label>
            <span className="font-label text-label-sm text-on-surface-muted">Bank or e-wallet account</span>
          </div>
          <AccountCombobox
            id="contribution-destination"
            value={destination}
            onChange={(v) => {
              setDestination(v);
              // Catalog/custom picks are free-text — clear the account link.
              const match = savedAccountOptions.find((o) => o.value === v);
              if (!match) setFundAccountId(null);
            }}
            onAccountSelect={(accountId) => setFundAccountId(accountId)}
            selectedAccountId={fundAccountId}
            savedAccounts={savedAccountOptions}
            icon={Landmark}
            placeholder="Select bank, e-wallet, or cash…"
            ariaLabelledBy="contribution-destination-label"
          />
          <div className="flex items-center justify-between gap-sm pt-0.5">
            <span className="font-label text-label-sm text-on-surface-muted">
              Supports multiple bank &amp; e-wallet accounts
            </span>
            <button
              type="button"
              onClick={() => setAddAccountOpen((o) => !o)}
              aria-expanded={addAccountOpen}
              className="font-label text-label-sm font-semibold text-accent hover:underline shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              + Add account
            </button>
          </div>

          {addAccountOpen && (
            <form
              onSubmit={handleAddAccount}
              className="bg-table-row-alt border border-outline rounded-lg p-sm flex flex-col gap-sm"
            >
              <input
                type="text"
                value={newAccountLabel}
                onChange={(e) => setNewAccountLabel(e.target.value)}
                placeholder="Bank or e-wallet (e.g., BDO, UnionBank)"
                maxLength={80}
                autoFocus
                className="w-full h-9 px-sm rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <HolderPicker
                members={members}
                value={newAccountHolder}
                onChange={setNewAccountHolder}
                placeholder="Account holder (optional)"
                ariaLabel="Account holder"
              />
              <div className="flex items-center justify-end gap-sm">
                <button
                  type="button"
                  onClick={() => setAddAccountOpen(false)}
                  className="h-8 px-sm rounded-md font-label text-label-md text-on-surface-muted hover:text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountPending || !newAccountLabel.trim()}
                  className="h-8 px-md rounded-md bg-primary text-on-primary font-label text-label-md font-semibold disabled:opacity-60"
                >
                  {accountPending ? "Saving…" : "Save account"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Date */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="contrib-date" className="font-label text-label-md text-on-surface-muted">Date</label>
          <div className="relative">
            <input
              id="contrib-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface tabular-nums focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
            <Calendar className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Note */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="contrib-note" className="font-label text-label-md text-on-surface-muted">
            Note (optional)
          </label>
          <input
            id="contrib-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Ref. number or remark…"
            className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        {/* Impact preview */}
        {parsed !== null && parsed > 0 && (
          <div className="bg-table-row-alt border border-outline rounded-xl px-md py-sm flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-sm text-on-surface-muted">Pot cash after save</span>
              <span className="font-label text-label-md font-semibold text-on-surface tabular-nums">
                {formatMinor(baselinePot, currencyCode)} → {formatMinor(potAfter, currencyCode)}
              </span>
            </div>
            {memberNetAfter !== null && (
              <div className="flex items-center gap-xs">
                <CheckCircle2 className={cn("w-3.5 h-3.5 shrink-0", memberNetAfter === 0 ? "text-positive" : memberNetAfter > 0 ? "text-positive" : "text-warning")} />
                <span className={cn("font-label text-label-md font-semibold tabular-nums", memberNetAfter === 0 ? "text-positive" : memberNetAfter > 0 ? "text-positive" : "text-warning")}>
                  {members.find((m) => m.id === memberId)?.name ?? "Member"} standing:{" "}
                  {memberNetAfter === 0
                    ? `Settled (${formatMinor(0, currencyCode)})`
                    : memberNetAfter > 0
                      ? `Refund ${formatMinor(memberNetAfter, currencyCode)}`
                      : `Owes ${formatMinor(-memberNetAfter, currencyCode)}`}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-sm text-on-surface-muted">Flow</span>
              <span className="font-label text-label-md font-semibold text-on-surface text-right whitespace-normal break-words [overflow-wrap:anywhere]">
                {flowSummary}
              </span>
            </div>
          </div>
        )}

        {error && (
          <p className="font-label text-label-sm text-destructive" role="alert">{error}</p>
        )}
      </form>
    </FormModal>
  );
}

import { WhatsAppSimulator } from "./whatsapp-simulator";

export const metadata = {
  title: "WhatsApp simulator | Pharmacy Assistance",
};

export default function WhatsAppPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">WhatsApp simulator</h1>
        <p className="mt-1 text-slate-600">
          No real phone number needed: this hits the same reply logic as the webhook stub.
          Try <strong>“Do you have Crocin?”</strong> or <strong>“Hi”</strong>.
        </p>
      </div>
      <WhatsAppSimulator />
    </div>
  );
}

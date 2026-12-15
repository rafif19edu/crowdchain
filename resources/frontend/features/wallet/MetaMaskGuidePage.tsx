import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STEPS = [
    {
        title: 'Install MetaMask',
        body: 'Open metamask.io on a computer with Chrome, Edge, Firefox or Brave and add the MetaMask extension. Create a new wallet and write the Secret Recovery Phrase on paper. Never share it, not even with CrowdChain.',
        link: { href: 'https://metamask.io/download/', label: 'metamask.io/download' },
    },
    {
        title: 'Show test networks and choose Sepolia',
        body: 'In MetaMask, open the network menu, turn on "Show test networks" and choose Sepolia. CrowdChain can also switch or add the network for you when you link your wallet.',
    },
    {
        title: 'Get free test funds',
        body: 'Sepolia test funds have no real value. Use a Sepolia faucet to send some to your wallet address; they are needed for donations and network fees. Linking your wallet does not need any funds.',
        link: { href: 'https://www.alchemy.com/faucets/ethereum-sepolia', label: 'Sepolia faucet' },
    },
    {
        title: 'Link your wallet to CrowdChain',
        body: 'Log in, open Profile & wallet and press "Sign to link". MetaMask shows a message from CrowdChain: check it and press Sign. Signing a message is free and cannot move your money.',
    },
];

/** Public MetaMask guide (FR-UM-13 support). */
export function MetaMaskGuidePage() {
    return (
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
            <PageHeader title="MetaMask guide" description="Four steps to get ready to donate or receive funds on CrowdChain." />
            <Alert variant="info">
                <AlertDescription>
                    <p>CrowdChain runs on the Ethereum Sepolia test network. No real money is used.</p>
                </AlertDescription>
            </Alert>
            <ol className="grid gap-4">
                {STEPS.map((step, i) => (
                    <li key={step.title}>
                        <Card className="gap-3">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-3">
                                    <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>
                                        {i + 1}
                                    </span>
                                    {step.title}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-2 text-muted-foreground">
                                <p>{step.body}</p>
                                {step.link && (
                                    <a href={step.link.href} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 font-semibold text-primary hover:underline">
                                        {step.link.label}
                                        <ExternalLink className="size-3.5" aria-hidden />
                                        <span className="sr-only">(opens in a new tab)</span>
                                    </a>
                                )}
                            </CardContent>
                        </Card>
                    </li>
                ))}
            </ol>
            <Button asChild>
                <Link to="/dashboard/profile">Go to Profile &amp; wallet</Link>
            </Button>
        </div>
    );
}

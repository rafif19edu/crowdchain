import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router";
import { Field, FormError, fieldA11y } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyServerErrors } from "@/lib/forms";
import { AuthCard } from "./AuthCard";
import { useLogin } from "./hooks";
import { type LoginValues, loginSchema } from "./schemas";

/**
 * Local development only: accounts from database/seeders/DevSeeder.php, the demo
 * donors and fundraisers from `php artisan demo:campaigns`
 * (database/seeders/Demo/DemoCampaignData.php), and the admin email from .env.
 * Only read inside `import.meta.env.DEV` below, so a production build drops
 * them. The admin password is never put here.
 */
const DEV_PASSWORD = "Dev-Password-123";
type DevAccount = { label: string; email: string; password?: string };
const DEV_ACCOUNT_GROUPS: { title: string; accounts: DevAccount[] }[] = [
    {
        title: "Admin",
        accounts: [
            {
                label: "Admin",
                email: import.meta.env.VITE_DEV_ADMIN_EMAIL ?? "",
            },
        ],
    },
    {
        title: "Donors",
        accounts: [
            {
                label: "Nurul Izzah",
                email: "izzah@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Daniel Wong",
                email: "daniel@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Kavitha Raman",
                email: "kavitha@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Donor 01",
                email: "donor01@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Donor 02",
                email: "donor02@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Donor 03",
                email: "donor03@crowdchain.test",
                password: DEV_PASSWORD,
            },
        ],
    },
    {
        title: "Fundraisers",
        accounts: [
            {
                label: "Rumah Kasih",
                email: "kasih@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Pusat Harapan",
                email: "harapan@crowdchain.test",
                password: DEV_PASSWORD,
            },
            {
                label: "Rumah Sejahtera",
                email: "sejahtera@crowdchain.test",
                password: DEV_PASSWORD,
            },
        ],
    },
];

/** S05 Log in (FR-UM-02). */
export function LoginPage() {
    const login = useLogin();
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<LoginValues>({
        resolver: zodResolver(loginSchema),
        defaultValues: { email: "", password: "", remember: false },
    });
    const { errors } = form.formState;

    const onSubmit = form.handleSubmit((values) => {
        setFormError(null);
        login.mutate(values, {
            // GuestOnly sends the user on once /auth/me holds them.
            onError: (error) =>
                setFormError(
                    applyServerErrors(form, error, ["email", "password"]),
                ),
        });
    });

    // Dev quick fill: fill the form and log in through the normal login call.
    const quickFill = (account: DevAccount) => {
        form.setValue("email", account.email);
        form.setValue("password", account.password ?? "");
        if (account.password) {
            void onSubmit();
        } else {
            form.setFocus("password");
        }
    };

    return (
        <AuthCard
            title="Log in"
            description="Welcome back to CrowdChain."
            footer={
                <>
                    New to CrowdChain?{" "}
                    <Link
                        to="/register"
                        className="font-semibold text-link hover:underline"
                    >
                        Create an account
                    </Link>
                </>
            }
        >
            <form onSubmit={onSubmit} noValidate className="grid gap-5">
                <FormError message={formError} />
                <Field id="email" label="Email" error={errors.email?.message}>
                    <Input
                        type="email"
                        autoComplete="email"
                        {...fieldA11y("email", errors.email?.message)}
                        {...form.register("email")}
                    />
                </Field>
                <Field
                    id="password"
                    label="Password"
                    error={errors.password?.message}
                >
                    <Input
                        type="password"
                        autoComplete="current-password"
                        {...fieldA11y("password", errors.password?.message)}
                        {...form.register("password")}
                    />
                </Field>
                <div className="flex items-center justify-between gap-4">
                    <Controller
                        control={form.control}
                        name="remember"
                        render={({ field }) => (
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="remember"
                                    checked={field.value}
                                    onCheckedChange={(v) =>
                                        field.onChange(v === true)
                                    }
                                />
                                <Label
                                    htmlFor="remember"
                                    className="font-normal"
                                >
                                    Remember me
                                </Label>
                            </div>
                        )}
                    />
                    <Link
                        to="/forgot-password"
                        className="text-sm font-medium text-link hover:underline"
                    >
                        Forgot password?
                    </Link>
                </div>
                <Button type="submit" size="lg" disabled={login.isPending}>
                    {login.isPending ? "Logging in…" : "Log in"}
                </Button>
                {import.meta.env.DEV && (
                    <div className="grid gap-3 rounded-md border border-dashed p-3">
                        <p className="text-xs text-muted-foreground">
                            Quick log in (local only)
                        </p>
                        {DEV_ACCOUNT_GROUPS.map((group) => (
                            <div key={group.title} className="grid gap-1.5">
                                <p className="text-xs font-medium">
                                    {group.title}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {group.accounts.map((account) => (
                                        <Button
                                            key={account.email || account.label}
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={login.isPending}
                                            onClick={() => quickFill(account)}
                                        >
                                            {account.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </form>
        </AuthCard>
    );
}

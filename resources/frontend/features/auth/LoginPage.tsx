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
 * Local development only: the admin email from .env, donor01 from
 * database/seeders/DevSeeder.php and the first NGO from
 * `php artisan seed:campaigns`. Only read inside `import.meta.env.DEV` below,
 * so a production build drops them. The admin password is never put here.
 */
const DEV_PASSWORD = "Dev-Password-123";
type DevAccount = { label: string; email: string; password?: string };
const DEV_ACCOUNTS: DevAccount[] = [
    { label: "Admin", email: import.meta.env.VITE_DEV_ADMIN_EMAIL ?? "" },
    {
        label: "Donor 01",
        email: "donor01@crowdchain.test",
        password: DEV_PASSWORD,
    },
    {
        label: "NGO 01",
        email: "org01@crowdchain.test",
        password: DEV_PASSWORD,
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

    // Quick log in: fill both fields and log in through the normal login call.
    // The admin gets only the email, then types the password.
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
                    <div
                        role="group"
                        aria-labelledby="quick-log-in"
                        className="grid gap-3 rounded-md border border-dashed p-3"
                    >
                        <p
                            id="quick-log-in"
                            className="text-xs text-muted-foreground"
                        >
                            Quick log in (local only)
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {DEV_ACCOUNTS.map((account) => (
                                <Button
                                    key={account.label}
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
                )}
            </form>
        </AuthCard>
    );
}

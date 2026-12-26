'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { LoginSchema } from '@repo/shared';
import type * as z from 'zod';

type LoginInput = z.infer<typeof LoginSchema>;

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { apiClient } from '@/lib/api';

export default function LoginPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [platform, setPlatform] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    shouldUnregister: true,
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginInput) => {
    setIsLoading(true);
    try {
      const response = await apiClient.post('/auth/login', data);
      const { accessToken } = response.data.data;

      // Store in non-HttpOnly cookie for client-side access
      document.cookie = `access_token=${accessToken}; path=/; max-age=900; SameSite=Strict`;

      queryClient.clear();
      toast.success(t('success'));
      router.replace('/dashboard');
    } catch {
      toast.error(t('invalidCredentials'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-muted/40 flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-1 text-center">
          <CardTitle className="text-2xl font-bold">
            {t(platform ? 'platformLogin' : 'institutionLogin')}
          </CardTitle>
          <CardDescription>{t('tagline')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {!platform && (
              <div className="space-y-2">
                <Label htmlFor="tenantSlug">{t('institutionCode')}</Label>
                <Input
                  id="tenantSlug"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  aria-describedby="slugHint"
                  aria-invalid={!!errors.tenantSlug}
                  {...register('tenantSlug')}
                />
                <p
                  id="slugHint"
                  className={
                    errors.tenantSlug ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'
                  }
                >
                  {t(errors.tenantSlug ? 'invalidCode' : 'codeHint')}
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">{t('email')}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder={t('emailPlaceholder')}
                {...register('email')}
                className={errors.email ? 'border-destructive' : ''}
              />
              {errors.email && <p className="text-destructive text-sm">{errors.email.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('password')}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder={t('passwordPlaceholder')}
                {...register('password')}
                className={errors.password ? 'border-destructive' : ''}
              />
              {errors.password && (
                <p className="text-destructive text-sm">{errors.password.message}</p>
              )}
            </div>
            <Button className="w-full" type="submit" disabled={isLoading}>
              {isLoading ? '...' : t('submit')}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <Button
            type="button"
            variant="link"
            disabled={isLoading}
            onClick={() => setPlatform((current) => !current)}
          >
            {t(platform ? 'institutionLogin' : 'platformLogin')}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/ui/Screen';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ConfigBanner } from '../../components/ui/ConfigBanner';
import { useTheme } from '../../theme/ThemeProvider';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/useAuthStore';
import { isSupabaseConfigured } from '../../config/env';
import { Spacing } from '../../theme/tokens';

const registrationSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  house_number: z.string().min(1, 'House number is required'),
  street: z.string().min(2, 'Street is required'),
  area_locality: z.string().min(2, 'Area / Locality is required'),
  landmark: z.string().optional(),
  pincode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  additional_info: z.string().optional(),
});

type RegistrationForm = z.infer<typeof registrationSchema>;

export const LoginScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const setSession = useAuthStore((s) => s.setSession);
  const signInUnconfiguredLocal = useAuthStore((s) => s.signInUnconfiguredLocal);

  const [step, setStep] = useState<'mobile' | 'otp' | 'register'>('mobile');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [isDevOtpMode, setIsDevOtpMode] = useState(!isSupabaseConfigured);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegistrationForm>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      full_name: '',
      house_number: '',
      street: '',
      area_locality: '',
      landmark: '',
      pincode: '',
      additional_info: '',
    },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async () => {
    const cleaned = mobile.replace(/\D/g, '');
    const isValidTestOrIndian = cleaned === '1234567890' || /^[6-9]\d{9}$/.test(cleaned);
    if (!isValidTestOrIndian) {
      Alert.alert(t('brand.name'), t('auth.invalidMobile'));
      return;
    }

    // Temporary fallback when Supabase / 2Factor keys are not configured yet
    if (!isSupabaseConfigured) {
      setIsDevOtpMode(true);
      setCooldown(60);
      setStep('otp');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-otp', {
        body: { mobile_number: cleaned },
      });
      if (error || data?.error) {
        Alert.alert(t('brand.name'), data?.error ?? error?.message ?? t('common.errorGeneric'));
        return;
      }
      setIsDevOtpMode(Boolean(data?.dev_bypass));
      setCooldown(data?.resend_cooldown_seconds ?? 60);
      setStep('otp');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (regData?: RegistrationForm) => {
    const trimmedOtp = otp.trim();
    const isValidOtp = /^\d{6}$/.test(trimmedOtp) || (isDevOtpMode && trimmedOtp === '1234');
    if (!isValidOtp) {
      Alert.alert(t('brand.name'), t('auth.invalidOtp'));
      return;
    }

    if (!isSupabaseConfigured) {
      if (trimmedOtp !== '1234') {
        Alert.alert(t('brand.name'), 'Enter temporary OTP 1234');
        return;
      }
      signInUnconfiguredLocal(mobile.replace(/\D/g, ''), regData?.full_name);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('verify-otp', {
        body: {
          mobile_number: mobile.replace(/\D/g, ''),
          otp: trimmedOtp,
          registration: regData,
        },
      });

      if (error || data?.error) {
        Alert.alert(t('brand.name'), data?.error ?? error?.message ?? t('common.errorGeneric'));
        return;
      }

      if (data?.requires_registration) {
        setStep('register');
        return;
      }

      if (data?.session) {
        await supabase.auth.setSession(data.session);
        await setSession(data.session);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <View style={styles.logoWrap}>
        <BrandLogo size="lg" showTagline />
      </View>

      <ConfigBanner />

      <Card>
        <Text style={[styles.heading, { color: colors.text }]}>{t('auth.welcomeTitle')}</Text>

        {step === 'mobile' && (
          <>
            <Input
              label={t('auth.mobileLabel')}
              placeholder={t('auth.mobilePlaceholder')}
              keyboardType="phone-pad"
              maxLength={10}
              value={mobile}
              onChangeText={setMobile}
            />
            <Button title={t('auth.sendOtp')} onPress={handleSendOtp} loading={loading} />
          </>
        )}

        {step === 'otp' && (
          <>
            <Text style={[styles.subtext, { color: colors.textSecondary }]}>+91 {mobile}</Text>
            {isDevOtpMode && (
              <Text style={[styles.subtext, { color: colors.warning, fontWeight: '600', fontSize: 12 }]}>
                2Factor.in keys not configured — use temporary OTP: 1234 (Admin: 1234567890)
              </Text>
            )}
            <Input
              label={t('auth.otpLabel')}
              placeholder={t('auth.otpPlaceholder')}
              keyboardType="number-pad"
              maxLength={6}
              value={otp}
              onChangeText={setOtp}
            />
            <Button title={t('auth.verifyOtp')} onPress={() => handleVerifyOtp()} loading={loading} />

            <View style={styles.resendRow}>
              {cooldown > 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                  {t('auth.resendIn', { seconds: cooldown })}
                </Text>
              ) : (
                <TouchableOpacity onPress={handleSendOtp}>
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>
                    {t('auth.resendOtp')}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setStep('mobile')}>
                <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{t('common.back')}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {step === 'register' && (
          <>
            <Text style={[styles.subtext, { color: colors.primary, fontWeight: '600' }]}>
              {t('auth.completeRegistration')}
            </Text>

            <Controller
              control={control}
              name="full_name"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.fullName')} value={value} onChangeText={onChange} error={errors.full_name?.message} />
              )}
            />
            <Controller
              control={control}
              name="house_number"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.houseNumber')} value={value} onChangeText={onChange} error={errors.house_number?.message} />
              )}
            />
            <Controller
              control={control}
              name="street"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.street')} value={value} onChangeText={onChange} error={errors.street?.message} />
              )}
            />
            <Controller
              control={control}
              name="area_locality"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.areaLocality')} value={value} onChangeText={onChange} error={errors.area_locality?.message} />
              )}
            />
            <Controller
              control={control}
              name="landmark"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.landmark')} value={value ?? ''} onChangeText={onChange} />
              )}
            />
            <Controller
              control={control}
              name="pincode"
              render={({ field: { onChange, value } }) => (
                <Input
                  label={t('auth.pincode')}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={value}
                  onChangeText={onChange}
                  error={errors.pincode?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="additional_info"
              render={({ field: { onChange, value } }) => (
                <Input label={t('auth.additionalInfo')} value={value ?? ''} onChangeText={onChange} />
              )}
            />

            <Button
              title={t('auth.createAccount')}
              onPress={handleSubmit((vals) => handleVerifyOtp(vals))}
              loading={loading}
            />
          </>
        )}
      </Card>
    </Screen>
  );
};

const styles = StyleSheet.create({
  logoWrap: {
    marginVertical: Spacing.xl,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  subtext: {
    fontSize: 14,
    marginBottom: Spacing.md,
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
  },
});

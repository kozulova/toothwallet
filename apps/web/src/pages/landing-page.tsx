import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  GoogleSignInButton,
  GoogleSignInProvider,
  GoogleSignInStatus,
} from '@/features/auth/google-sign-in';
import { BenefitsSection } from '@/features/landing/benefits-section';
import { ExpensesSection } from '@/features/landing/expenses-section';
import { FamilySection } from '@/features/landing/family-section';
import { FaqSection } from '@/features/landing/faq-section';
import { FinalSection } from '@/features/landing/final-section';
import { HeroSection } from '@/features/landing/hero-section';
import { PrivacySection } from '@/features/landing/privacy-section';
import { PublicPage } from '@/features/landing/public-page';
import { ShowcaseSection } from '@/features/landing/showcase-section';
import { StepsSection } from '@/features/landing/steps-section';
import { UseCasesSection } from '@/features/landing/use-cases-section';
import { useMediaQuery } from '@/hooks/use-media-query';

/** What everyone sees at "/" who is not signed in. RequireUser loads it. */
export default function LandingPage() {
  const { t } = useTranslation();
  const isWide = useMediaQuery('(min-width: 640px)');

  useEffect(() => {
    document.title = t('landing.pageTitle');
  }, [t]);

  useEffect(() => {
    // The browser looked for the section before this page was there.
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <GoogleSignInProvider>
      <PublicPage
        action={<GoogleSignInButton variant={isWide ? 'medium' : 'small'} />}
        status={<GoogleSignInStatus />}
      >
        <HeroSection />
        <BenefitsSection />
        <StepsSection />
        <ShowcaseSection />
        <FamilySection />
        <ExpensesSection />
        <UseCasesSection />
        <PrivacySection />
        <FaqSection />
        <FinalSection />
      </PublicPage>
    </GoogleSignInProvider>
  );
}

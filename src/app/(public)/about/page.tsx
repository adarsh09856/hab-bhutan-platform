import AboutPageClient from './AboutPageClient';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

type GovernanceRecord = {
  category: string;
  roleTitle: string;
  individualName: string;
  chapterOrNote: string | null;
  photoUrl: string | null;
  bio: string | null;
};

function publicPerson(record: GovernanceRecord) {
  const noteParts = String(record.chapterOrNote || '').split('||photo:');
  return {
    role: record.roleTitle,
    name: record.individualName,
    note: noteParts[0].trim(),
    photo: record.photoUrl || noteParts[1]?.trim() || '',
    bio: record.bio || '',
  };
}

export default async function AboutPage() {
  const [setting, records] = await Promise.all([
    prisma.siteSetting.findUnique({
      where: { id: 'default' },
      select: {
        aboutMandateText: true,
        aboutIntro: true,
        aboutStats: true,
        csoRegistration: true,
        stat1Number: true,
        stat3Number: true,
        visionTitle: true,
        visionBody: true,
        heroParagraph: true,
        missionTitle: true,
        missionBody: true,
        aboutMandatePara2: true,
        aboutObjectives: true,
        aboutValues: true,
        govNote: true,
        trustBadges: true,
        aboutBandImageUrl: true,
      },
    }).catch(() => null),
    prisma.governanceRecord.findMany({
      orderBy: { sortOrder: 'asc' },
      select: {
        category: true,
        roleTitle: true,
        individualName: true,
        chapterOrNote: true,
        photoUrl: true,
        bio: true,
      },
    }).catch(() => null),
  ]);

  let initialSiteSettings: Record<string, any> | null = null;
  if (setting) {
    const trustBadges = setting.trustBadges && typeof setting.trustBadges === 'object' && !Array.isArray(setting.trustBadges)
      ? setting.trustBadges as Record<string, unknown>
      : {};
    const configuredBandImage = typeof setting.aboutBandImageUrl === 'string' ? setting.aboutBandImageUrl : '';
    const aboutBandImage = !configuredBandImage || /training_workshop|placeholder/i.test(configuredBandImage)
      ? '/assets/photos/about-hab.jpg'
      : configuredBandImage;

    initialSiteSettings = {
      aboutMandateText: setting.aboutMandateText,
      aboutIntro: setting.aboutIntro,
      aboutStats: setting.aboutStats,
      csoRegistration: setting.csoRegistration,
      stat1Number: setting.stat1Number,
      stat3Number: setting.stat3Number,
      visionTitle: setting.visionTitle,
      visionBody: setting.visionBody,
      heroParagraph: setting.heroParagraph,
      missionTitle: setting.missionTitle,
      missionBody: setting.missionBody,
      aboutMandatePara2: setting.aboutMandatePara2,
      aboutObjectives: setting.aboutObjectives,
      aboutValues: setting.aboutValues,
      govNote: setting.govNote,
      aboutBannerImage: typeof trustBadges.aboutBannerImage === 'string' ? trustBadges.aboutBannerImage : aboutBandImage,
      aboutBannerPosition: typeof trustBadges.aboutBannerPosition === 'string' ? trustBadges.aboutBannerPosition : 'center 12%',
    };
  }

  const initialGovernance = records ? {
    board: records.filter((record) => record.category === 'BOARD_OF_TRUSTEES').map(publicPerson),
    team: records.filter((record) => record.category === 'SECRETARIAT').map(publicPerson),
    milestones: records
      .filter((record) => record.category === 'MILESTONE')
      .map((record) => ({ y: record.roleTitle, t: record.individualName })),
  } : null;

  return <AboutPageClient initialSiteSettings={initialSiteSettings} initialGovernance={initialGovernance} />;
}

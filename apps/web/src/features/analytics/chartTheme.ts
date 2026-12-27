import { useEffect, useState } from 'react';

export function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export function useIsMobileChart(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

export function getChartColors(isDark: boolean) {
  return isDark
    ? {
        grid: '#45454C',
        axisLine: '#5A5A63',
        angleTick: '#F0EADE',
        radiusTick: '#B8B0A4',
        stroke: '#F0EADE',
        fill: '#EADEC8',
        fillOpacity: 0.22,
        tooltipBg: '#1E1E21',
        tooltipBorder: '#C9BEAA',
        tooltipText: '#F0EADE',
        tooltipLabel: '#EADEC8',
        legendText: '#E0D6C4',
        // Distinct muted editorial tones tuned for #161618 dark card surfaces
        barRule: '#9BC49E',       // sage
        barPrimary: '#93B4D1',    // slate blue
        barValidation: '#EADEC8', // warm cream
        barConfidence: '#E0BA78', // amber ochre
        cursor: 'rgba(234, 222, 200, 0.08)',
        tooltipShadow: '3px 3px 0 0 #0A0A0B, 4px 4px 0 0 #34343A',
      }
    : {
        grid: '#B8A692',
        axisLine: '#705341',
        angleTick: '#2A1A13',
        radiusTick: '#705341',
        stroke: '#5C3A26',
        fill: '#8A581A',
        fillOpacity: 0.14,
        tooltipBg: '#FDFAF4',
        tooltipBorder: '#4A2F23',
        tooltipText: '#2A1A13',
        tooltipLabel: '#4A2F23',
        legendText: '#2A1A13',
        barRule: '#345E40',       // botanical sage
        barPrimary: '#2C4C68',    // fountain-pen slate
        barValidation: '#5C3A26', // roasted coffee
        barConfidence: '#8A581A', // amber ochre
        cursor: 'rgba(92, 58, 38, 0.06)',
        tooltipShadow: '3px 3px 0 0 #5C3A26',
      };
}

export function getTooltipStyle(colors: ReturnType<typeof getChartColors>) {
  return {
    backgroundColor: colors.tooltipBg,
    borderColor: colors.tooltipBorder,
    borderRadius: '8px',
    fontFamily: 'IBM Plex Mono, monospace',
    fontSize: '12px',
    color: colors.tooltipText,
    boxShadow: colors.tooltipShadow,
  };
}

export function getTooltipLabelStyle(colors: ReturnType<typeof getChartColors>) {
  return {
    color: colors.tooltipLabel,
    fontWeight: 600,
    marginBottom: '4px',
  };
}

export function getTooltipItemStyle(colors: ReturnType<typeof getChartColors>) {
  return {
    color: colors.tooltipText,
    padding: '1px 0',
  };
}

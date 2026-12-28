// Mobile equivalents of dashboard/src/index.css :root. Keep in sync with web.
export const theme = {
  bg:'#070913', bgTop:'#1A223F', surface:'#0E1322', surface2:'#161C30', surface3:'#1F2742',
  border:'rgba(255,255,255,0.08)', borderStrong:'rgba(255,255,255,0.16)',
  text:'#F8FAFC', muted:'#94A3B8', blue:'#3B82F6', blueText:'#80ADFF',
  red:'#FF3849', green:'#10B981', amber:'#F59E0B', purple:'#8B5CF6',
  blueSolid:'#1D4ED8', redSolid:'#B91C32',
  radius:{sm:8,md:14,lg:20,xl:28},
  gradient:{blue:['#3B82F6','#1D4ED8'] as const,red:['#FF4458','#D8142B'] as const,
    sos:['#FF5264','#E6132D','#990012'] as const,green:['#10B981','#047857'] as const,
    surface:['#161C30','#0E1322'] as const,background:['#1A223F','#070913','#070913'] as const}
} as const;

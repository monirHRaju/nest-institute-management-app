'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Building2,
  Users,
  BookOpen,
  Calendar,
  CreditCard,
  ClipboardList,
  BarChart,
  Settings,
  LogOut,
  LayoutDashboard,
  Tags,
  UserPlus,
  UserCog,
  Wallet,
  GraduationCap,
  MessageSquare,
} from 'lucide-react';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useAuth } from '@/hooks/use-auth';
import { logout } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export function AppSidebar() {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();

  const handleLogout = async () => {
    try {
      await logout();
      queryClient.clear();
      window.location.replace('/login');
    } catch {
      toast.error(t('logoutFailed'));
    }
  };

  // Define nav items based on role
  const role = user?.role;
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const items =
    role === 'SUPER_ADMIN'
      ? [
          { title: t('dashboard'), url: '/dashboard', icon: LayoutDashboard },
          { title: t('tenants'), url: '/dashboard/tenants', icon: Building2 },
          { title: t('settings'), url: '/dashboard/settings', icon: Settings },
        ]
      : role === 'INSTRUCTOR'
        ? [
            { title: t('dashboard'), url: '/dashboard', icon: LayoutDashboard },
            { title: t('myBatches'), url: '/dashboard/batches', icon: Calendar },
            { title: t('students'), url: '/dashboard/students', icon: Users },
            { title: t('attendance'), url: '/dashboard/attendance', icon: ClipboardList },
            { title: 'Exams', url: '/dashboard/exams', icon: GraduationCap },
            { title: 'Payroll', url: '/dashboard/payroll', icon: Wallet },
          ]
        : role === 'STUDENT'
          ? [
              { title: t('dashboard'), url: '/dashboard', icon: LayoutDashboard },
              { title: t('attendance'), url: '/dashboard/attendance', icon: ClipboardList },
              { title: t('myFees'), url: '/dashboard/fees', icon: CreditCard },
              { title: 'Results', url: '/dashboard/exams', icon: GraduationCap },
            ]
          : [
              { title: t('dashboard'), url: '/dashboard', icon: LayoutDashboard },
              { title: t('admissions'), url: '/dashboard/admissions', icon: UserPlus },
              { title: t('students'), url: '/dashboard/students', icon: Users },
              { title: 'Staff', url: '/dashboard/staff', icon: UserCog },
              { title: 'Payroll', url: '/dashboard/payroll', icon: Wallet },
              { title: 'Categories', url: '/dashboard/categories', icon: Tags },
              { title: t('courses'), url: '/dashboard/courses', icon: BookOpen },
              { title: t('batches'), url: '/dashboard/batches', icon: Calendar },
              { title: 'Exams', url: '/dashboard/exams', icon: GraduationCap },
              { title: t('fees'), url: '/dashboard/fees', icon: CreditCard },
              { title: t('attendance'), url: '/dashboard/attendance', icon: ClipboardList },
              { title: 'SMS & Alerts', url: '/dashboard/sms', icon: MessageSquare },
              { title: t('reports'), url: '/dashboard/reports', icon: BarChart },
              { title: t('settings'), url: '/dashboard/settings', icon: Settings },
            ];

  if (isLoading) return <Sidebar />;

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-2 font-bold text-xl">
          <Building2 className="h-6 w-6 text-primary" />
          <span>EduManage</span>
        </div>
        {user && !isSuperAdmin && (
          <div className="text-xs text-muted-foreground mt-1">
            {user.tenantId} {/* Can map to tenant name later */}
          </div>
        )}
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={pathname === item.url}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout}>
              <LogOut />
              <span>{t('logout')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

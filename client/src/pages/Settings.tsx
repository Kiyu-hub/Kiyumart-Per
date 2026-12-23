import { useEffect, useState } from "react";
import { useIsDark, toggleTheme as toggleAppTheme } from "@/lib/theme";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSettings } from "@/pages/mobile/MobileSettings";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { fetchSameOrigin, fetchSameOriginJson } from "@/lib/queryClient";
import { downloadReportPdf } from "@/lib/reportPdf";
import { enablePush, disablePush, isPushOn, testPushDelivery } from "@/lib/pushNotifications";
import { displayOrderNumber } from "@/lib/orderNumber";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { 
  Bell, 
  Shield, 
  CreditCard, 
  User, 
  Mail,
  Moon,
  Sun
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type ExportPayload = {
  exportedAt: string;
  account: Record<string, any>;
  store: Record<string, any> | null;
  cart: Array<Record<string, any>>;
  wishlist: Array<Record<string, any>>;
  notifications: Array<Record<string, any>>;
  orders: Array<Record<string, any>>;
  supportConversations: Array<Record<string, any>>;
};

export default function Settings() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const theme: "light" | "dark" = useIsDark() ? "dark" : "light";
  const { isMobile } = useMobileDevice();
  const [isExporting, setIsExporting] = useState(false);
  const [isPreparingPdf, setIsPreparingPdf] = useState(false);
  
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [pushNotifications, setPushNotificationsState] = useState(false);
  useEffect(() => { void isPushOn().then(setPushNotificationsState); }, []);
  // The switch really turns phone/browser notifications on or off for this device.
  const setPushNotifications = (on: boolean) => {
    if (!on) {
      setPushNotificationsState(false);
      void disablePush();
      return;
    }
    void enablePush().then(async (result) => {
      if (!result.ok) {
        setPushNotificationsState(false);
        toast({ title: "Couldn't turn on notifications", description: result.reason, variant: "destructive" });
        return;
      }
      const test = await testPushDelivery();
      setPushNotificationsState(test.ok);
      if (!test.ok) {
        toast({ title: "Notifications need attention", description: test.reason, variant: "destructive" });
      } else {
        toast({ title: "Notifications are on", description: "A test alert was sent. Calls can ring while the app is closed when this device has internet." });
      }
    }).catch((error) => {
      setPushNotificationsState(false);
      toast({
        title: "Couldn't turn on notifications",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    });
  };
  const [orderUpdates, setOrderUpdates] = useState(true);
  const [promotionalEmails, setPromotionalEmails] = useState(false);

  const handleSavePreferences = () => {
    toast({
      title: "Preferences saved",
      description: "Your notification preferences have been updated.",
    });
  };

  const toggleTheme = () => { toggleAppTheme(); };

  const handleDownloadData = async () => {
    try {
      setIsExporting(true);
      const response = await fetchSameOrigin("/api/profile/export", {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        let message = "Could not prepare your data export right now.";
        try {
          const payload = await response.json();
          message = payload?.error || message;
        } catch {
          // Ignore malformed error body.
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const fileNameMatch = response.headers.get("content-disposition")?.match(/filename=\"?([^"]+)\"?/i);
      const fileName = fileNameMatch?.[1] || "kiyumart-data-export.json";
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      toast({
        title: "Data export ready",
        description: "Your account data has been downloaded.",
      });
    } catch (error: any) {
      toast({
        title: "Data export failed",
        description: error?.message || "Could not download your data right now.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not available";
    return date.toLocaleString("en-GH", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const handleDownloadPdf = async () => {
    try {
      setIsPreparingPdf(true);
      const exportData = await fetchSameOriginJson<ExportPayload>("/api/profile/export", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const account = exportData.account || {};
      const orders = Array.isArray(exportData.orders) ? exportData.orders : [];
      const wishlistItems = Array.isArray(exportData.wishlist) ? exportData.wishlist : [];
      const totalSpent = orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
      await downloadReportPdf({
        title: "My KiyuMart data",
        summary: [
          ["Name", String(account.name || "Customer")],
          ["Orders", String(orders.length)],
          ["Wishlist", String(wishlistItems.length)],
          ["Total spent", `GHS ${totalSpent.toFixed(2)}`],
        ],
        detailsTitle: "Account",
        details: [
          ["Email", String(account.email || "Not available")],
          ["Phone", String(account.phone || "Not available")],
          ["Exported", formatDateTime(exportData.exportedAt)],
        ],
        tables: [
          {
            title: "Orders",
            columns: ["Order", "Date", "Items", "Status", "Total"],
            widths: [1.9, 1.3, 1.8, 0.9, 0.9],
            alignRight: [4],
            rows: orders.map((order) => {
              const items = Array.isArray(order.items) ? order.items : [];
              return [
                displayOrderNumber(order as any),
                formatDateTime(order.createdAt),
                items.slice(0, 3).map((item: any) => `${item.productName} x${item.quantity}`).join(", ") || "-",
                String(order.status || "pending"),
                `GHS ${Number(order.totalAmount || 0).toFixed(2)}`,
              ];
            }),
            empty: "No orders yet.",
          },
          {
            title: "Wishlist",
            columns: ["Product", "Saved"],
            rows: wishlistItems.map((item) => [String(item.product?.name || "Product"), formatDateTime(item.createdAt)]),
            empty: "No saved items.",
          },
        ],
        fileName: `kiyumart-my-data-${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      toast({ title: "PDF downloaded", description: "Your data report was saved to your device." });
    } catch (error: any) {
      toast({
        title: "Couldn't make the PDF",
        description: error?.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsPreparingPdf(false);
    }
  };

  // Phone: approved phone layout (desktop below is unchanged).
  if (isMobile) {
    return (
      <MobileSettings
        emailNotifications={emailNotifications} setEmailNotifications={setEmailNotifications}
        pushNotifications={pushNotifications} setPushNotifications={setPushNotifications}
        orderUpdates={orderUpdates} setOrderUpdates={setOrderUpdates}
        promotionalEmails={promotionalEmails} setPromotionalEmails={setPromotionalEmails}
        isDarkTheme={theme === "dark"} toggleTheme={toggleTheme}
        onSave={handleSavePreferences}
        onAccountReport={handleDownloadPdf} isPreparingPdf={isPreparingPdf}
        onDownloadData={handleDownloadData} isExporting={isExporting}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      
      <main className="flex-1">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2" data-testid="text-page-title">
              Settings
            </h1>
            <p className="text-muted-foreground">
              Manage your account settings and preferences
            </p>
          </div>

          <div className="space-y-6">
            <Card data-testid="card-notifications">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Notifications
                </CardTitle>
                <CardDescription>
                  Manage how you receive notifications
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="email-notifications" className="text-base">
                      Email Notifications
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Receive order updates via email
                    </p>
                  </div>
                  <Switch
                    id="email-notifications"
                    checked={emailNotifications}
                    onCheckedChange={setEmailNotifications}
                    data-testid="switch-email-notifications"
                  />
                </div>
                
                <Separator />
                
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="push-notifications" className="text-base">
                      Push Notifications
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Messages and calls on this device, even when KiyuMart is closed
                    </p>
                  </div>
                  <Switch
                    id="push-notifications"
                    checked={pushNotifications}
                    onCheckedChange={setPushNotifications}
                    data-testid="switch-push-notifications"
                  />
                </div>
                
                <Separator />
                
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="order-updates" className="text-base">
                      Order Updates
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Get notified about order status changes
                    </p>
                  </div>
                  <Switch
                    id="order-updates"
                    checked={orderUpdates}
                    onCheckedChange={setOrderUpdates}
                    data-testid="switch-order-updates"
                  />
                </div>
                
                <Separator />
                
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="promotional-emails" className="text-base">
                      Promotional Emails
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Receive emails about sales and special offers
                    </p>
                  </div>
                  <Switch
                    id="promotional-emails"
                    checked={promotionalEmails}
                    onCheckedChange={setPromotionalEmails}
                    data-testid="switch-promotional-emails"
                  />
                </div>
                
                <Button 
                  onClick={handleSavePreferences}
                  className="w-full mt-4"
                  data-testid="button-save-preferences"
                >
                  Save Notification Preferences
                </Button>
              </CardContent>
            </Card>

            <Card data-testid="card-appearance">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {theme === "light" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  Appearance
                </CardTitle>
                <CardDescription>
                  Customize how KiyuMart looks
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="dark-mode" className="text-base">
                      Dark Mode
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Switch between light and dark theme
                    </p>
                  </div>
                  <Switch
                    id="dark-mode"
                    checked={theme === "dark"}
                    onCheckedChange={toggleTheme}
                    data-testid="switch-dark-mode"
                  />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-account">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Account Security
                </CardTitle>
                <CardDescription>
                  Manage your account security settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-base">Change Password</Label>
                    <p className="text-sm text-muted-foreground">
                      Update your password regularly
                    </p>
                  </div>
                  <Button 
                    variant="outline"
                    onClick={() => navigate("/change-password")}
                    data-testid="button-change-password"
                  >
                    Change
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-privacy">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Privacy
                </CardTitle>
                <CardDescription>
                  Manage your account
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button 
                  variant="outline" 
                  className="w-full text-destructive hover:text-destructive"
                  onClick={() => {
                    if (confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
                      toast({
                        title: "Account Deletion",
                        description: "Please contact support to permanently delete your account.",
                        variant: "destructive",
                      });
                    }
                  }}
                  data-testid="button-delete-account"
                >
                  Delete Account
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}

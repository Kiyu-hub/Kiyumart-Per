import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function ManagedStoreModeBanner() {
  const { user } = useAuth();
  const { toast } = useToast();
  const exitMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/admin/my-stores/exit"),
    onSuccess: () => window.location.assign("/admin/my-stores"),
    onError: (error: any) => {
      toast({
        title: "Could not exit store mode",
        description: error?.message || "Your super-admin session could not be restored.",
        variant: "destructive",
      });
    },
  });

  if (!user?.managedStoreSession) return null;

  return (
    <div className="sticky top-0 z-[80] flex min-h-11 items-center justify-between gap-3 bg-[#00695C] px-4 py-2 text-sm text-white shadow-md">
      <span className="min-w-0 truncate">
        My stores mode · Managing <strong>{user.storeName || "your store"}</strong>
      </span>
      <button
        type="button"
        onClick={() => exitMutation.mutate()}
        disabled={exitMutation.isPending}
        className="shrink-0 rounded-md border border-white/40 px-3 py-1.5 font-semibold hover:bg-white/10 disabled:opacity-60"
      >
        {exitMutation.isPending ? "Returning..." : "Exit"}
      </button>
    </div>
  );
}

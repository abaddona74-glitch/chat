import { Dispatch, SetStateAction, useState, useEffect } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { Group, ChatMode, UploadResponse, GroupRole, SidebarTab } from "../types";
import { readAxiosMessage, getAxiosStatus } from "../utils/formatters";

type GroupAdminOptions = {
  setGroups: Dispatch<SetStateAction<Group[]>>;
  setChatMode: Dispatch<SetStateAction<ChatMode>>;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  setSidebarTab: Dispatch<SetStateAction<SidebarTab>>;
  selectedGroupId: string;
  canManageGroupMembers: boolean;
  activeGroup: Group | null;
  uploadFile: (file: File) => Promise<UploadResponse>;
};

/** Creating and managing groups. */
export function useGroupAdmin({
  setGroups,
  setChatMode,
  setSelectedGroupId,
  setSelectedUserId,
  setSidebarTab,
  selectedGroupId,
  canManageGroupMembers,
  activeGroup,
  uploadFile,
}: GroupAdminOptions) {
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [addMemberIds, setAddMemberIds] = useState<string[]>([]);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");

  useEffect(() => {
    setEditGroupName(activeGroup?.name ?? "");
  }, [activeGroup?.id, activeGroup?.name]);

  const createGroup = async () => {
    if (!newGroupName.trim()) {
      toast.error("Guruh nomini kiriting.");
      return;
    }
    if (newGroupMembers.length === 0) {
      toast.error("Kamida 1 a'zoni tanlang.");
      return;
    }
    try {
      const response = await api.post<{ group: Group }>("/groups", {
        name: newGroupName.trim(),
        memberIds: newGroupMembers,
      });
      setGroups((prev) => {
        if (prev.some((g) => g.id === response.data.group.id)) return prev;
        return [response.data.group, ...prev];
      });
      setShowCreateGroup(false);
      setNewGroupName("");
      setNewGroupMembers([]);
      setChatMode("group");
      setSelectedGroupId(response.data.group.id);
      setSelectedUserId("");
      setSidebarTab((tab) => (tab === "groups" ? tab : "all"));
      toast.success("Guruh yaratildi!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Guruhni yaratib bo'lmadi."));
    }
  };

  const addMembersToGroup = async () => {
    if (!selectedGroupId || addMemberIds.length === 0) {
      toast.error("Kamida 1 a'zoni tanlang.");
      return;
    }
    if (!canManageGroupMembers) {
      toast.error("Sizda a'zo qo'shish huquqi yo'q.");
      return;
    }
    try {
      const response = await api.post<{ group: Group }>(
        `/groups/${selectedGroupId}/members`,
        {
          memberIds: addMemberIds,
        },
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      setShowAddGroupMembers(false);
      setAddMemberIds([]);
      toast.success("A'zolar qo'shildi!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "A'zolarni qo'shib bo'lmadi."));
    }
  };

  const updateGroupDetails = async (payload: {
    name?: string;
    avatarUrl?: string | null;
  }) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.patch<{ group: Group }>(
        `/groups/${selectedGroupId}`,
        payload,
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      return response.data.group;
    } catch (error) {
      if (getAxiosStatus(error) !== 404) {
        throw error;
      }

      const response = await api.put<{ group: Group }>(
        `/groups/${selectedGroupId}`,
        payload,
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      return response.data.group;
    }
  };

  const saveGroupName = async () => {
    const nextName = editGroupName.trim();
    if (!selectedGroupId || !nextName) {
      toast.error("Guruh nomini kiriting.");
      return;
    }
    if (activeGroup?.name === nextName) {
      setShowEditGroup(false);
      return;
    }
    try {
      await updateGroupDetails({ name: nextName });
      setShowEditGroup(false);
      toast.success("Guruh nomi yangilandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Guruh nomini yangilab bo'lmadi."));
    }
  };

  const handleGroupAvatarChange = async (file: File) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const uploaded = await uploadFile(file);
      await updateGroupDetails({ avatarUrl: uploaded.url });
      toast.success("Guruh rasmi yangilandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Guruh rasmini yangilab bo'lmadi."));
    }
  };

  const removeGroupAvatar = async () => {
    if (!selectedGroupId) {
      return;
    }
    try {
      await updateGroupDetails({ avatarUrl: null });
      toast.success("Guruh rasmi olib tashlandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Guruh rasmini olib tashlab bo'lmadi."));
    }
  };

  const updateGroupMemberRole = async (
    memberUserId: string,
    role: Exclude<GroupRole, "OWNER">,
  ) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.patch<{ group: Group }>(
        `/groups/${selectedGroupId}/members/${memberUserId}/role`,
        { role },
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      toast.success(
        role === "ADMIN" ? "A'zo admin qilindi." : "Adminlik olib tashlandi.",
      );
    } catch (error) {
      toast.error(readAxiosMessage(error, "A'zo rolini o'zgartirib bo'lmadi."));
    }
  };

  const kickGroupMember = async (memberUserId: string) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.delete<{ group: Group }>(
        `/groups/${selectedGroupId}/members/${memberUserId}`,
      );
      if (response.data.group) {
        setGroups((prev) =>
          prev.map((g) =>
            g.id === response.data.group.id ? response.data.group : g,
          ),
        );
      }
      toast.success("A'zo guruhdan chiqarildi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "A'zoni chiqarib bo'lmadi."));
    }
  };

  const unmuteGroupMember = async (memberUserId: string) => {
    if (!selectedGroupId) return;
    try {
      // The server sends the changed group to everyone in it, this app included.
      await api.delete(`/groups/${selectedGroupId}/members/${memberUserId}/mute`);
      toast.success("Yozishga ruxsat berildi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Cheklovni yechib bo'lmadi."));
    }
  };

  return {
    createGroup,
    addMembersToGroup,
    saveGroupName,
    handleGroupAvatarChange,
    removeGroupAvatar,
    updateGroupMemberRole,
    kickGroupMember,
    unmuteGroupMember,
    showCreateGroup,
    setShowCreateGroup,
    newGroupName,
    setNewGroupName,
    newGroupMembers,
    setNewGroupMembers,
    showAddGroupMembers,
    setShowAddGroupMembers,
    addMemberIds,
    setAddMemberIds,
    showEditGroup,
    setShowEditGroup,
    editGroupName,
    setEditGroupName,
  };
}

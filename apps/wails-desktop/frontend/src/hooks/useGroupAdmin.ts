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
      toast.error("Enter group name.");
      return;
    }
    if (newGroupMembers.length === 0) {
      toast.error("Select at least 1 member.");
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
      setSidebarTab("groups");
      toast.success("Group created!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to create group."));
    }
  };

  const addMembersToGroup = async () => {
    if (!selectedGroupId || addMemberIds.length === 0) {
      toast.error("Select at least 1 member.");
      return;
    }
    if (!canManageGroupMembers) {
      toast.error("You do not have permission to add members.");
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
      toast.success("Members added!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to add members."));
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
      toast.error("Enter group name.");
      return;
    }
    if (activeGroup?.name === nextName) {
      setShowEditGroup(false);
      return;
    }
    try {
      await updateGroupDetails({ name: nextName });
      setShowEditGroup(false);
      toast.success("Group name updated.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update group name."));
    }
  };

  const handleGroupAvatarChange = async (file: File) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const uploaded = await uploadFile(file);
      await updateGroupDetails({ avatarUrl: uploaded.url });
      toast.success("Group photo updated.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update group photo."));
    }
  };

  const removeGroupAvatar = async () => {
    if (!selectedGroupId) {
      return;
    }
    try {
      await updateGroupDetails({ avatarUrl: null });
      toast.success("Group photo removed.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove group photo."));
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
        role === "ADMIN" ? "Member promoted to admin." : "Admin role removed.",
      );
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update member role."));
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
      toast.success("Member removed from group.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove member."));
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

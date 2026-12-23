import { useCallback, useState } from "react";
import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { getHousehold, type HouseholdMember } from "./api";

/**
 * The household's members, for "Shared with …" and "Added by …": loaded each time the screen
 * comes into focus. Empty until loaded, and in a household of one there are no others.
 */
export function useHouseholdMembers() {
  const { getToken, sessionId } = useAuth();
  const [members, setMembers] = useState<HouseholdMember[]>([]);

  const load = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      setMembers((await getHousehold(token)).members);
    } catch {
      /* the shared lines just don't show */
    }
  }, [getToken]);

  useFocusEffect(
    useCallback(() => {
      if (sessionId) load();
    }, [load, sessionId])
  );

  const others = members.filter((m) => !m.isMe);
  return { members, others, reload: load };
}

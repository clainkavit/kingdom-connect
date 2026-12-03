import { notifyManager } from "@tanstack/react-query";
import { afterEach } from "vitest";
import { clearMemberCache } from "./lib/cache";

notifyManager.setScheduler((callback) => callback());

afterEach(() => clearMemberCache());

"use client";

import checkIcon from "@iconify-icons/tabler/check";
import copyIcon from "@iconify-icons/tabler/copy";
import saveIcon from "@iconify-icons/tabler/device-floppy";
import viewIcon from "@iconify-icons/tabler/eye";
import sourceIcon from "@iconify-icons/tabler/file-code";
import createIcon from "@iconify-icons/tabler/file-plus";
import pdfIcon from "@iconify-icons/tabler/file-type-pdf";
import expiryIcon from "@iconify-icons/tabler/hourglass";
import infinityIcon from "@iconify-icons/tabler/infinity";
import loadingIcon from "@iconify-icons/tabler/loader-2";
import editIcon from "@iconify-icons/tabler/pencil";
import plusIcon from "@iconify-icons/tabler/plus";
import retryIcon from "@iconify-icons/tabler/refresh";
import resetIcon from "@iconify-icons/tabler/rotate-2";
import publishIcon from "@iconify-icons/tabler/send";
import deleteIcon from "@iconify-icons/tabler/trash";
import { Icon } from "@iconify/react/offline";

const icons = {
  check: checkIcon,
  copy: copyIcon,
  save: saveIcon,
  view: viewIcon,
  source: sourceIcon,
  create: createIcon,
  pdf: pdfIcon,
  expiry: expiryIcon,
  infinity: infinityIcon,
  loading: loadingIcon,
  edit: editIcon,
  plus: plusIcon,
  retry: retryIcon,
  reset: resetIcon,
  publish: publishIcon,
  delete: deleteIcon,
};

export function ActionIcon({ name }: { name: keyof typeof icons }) {
  return <Icon icon={icons[name]} className={`action-icon${name === "loading" ? " is-spinning" : ""}`} width={18} height={18} aria-hidden="true" focusable="false" />;
}

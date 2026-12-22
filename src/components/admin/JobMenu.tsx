'use client';

import { MoreVertical } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { STAGE_LABELS, STAGES, type Flag, type Stage } from '@/lib/jobs';
import styles from '@/styles/modules/pages/admin.module.css';
import { FlagDialog, StageDialog, type JobRef } from './JobDialogs';

/** The actions on a job in a list or on a card: open, change stage, hold, cancel, release. */
export function JobMenu({ job, onChanged }: { job: JobRef; onChanged: () => void }) {
  const [to, setTo] = useState<Stage | null>(null);
  const [flag, setFlag] = useState<Flag | null>(null);
  const open = job.flag === 'none';
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className={styles.iconButton} aria-label={`Actions for ${job.jobNumber}`}>
          <MoreVertical size={18} aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className={styles.menu} align="end" sideOffset={4}>
            <DropdownMenu.Item asChild className={styles.menuItem}>
              <Link href={`/admin/jobs/${job.id}`}>Open job</Link>
            </DropdownMenu.Item>
            {open && (
              <DropdownMenu.Sub>
                <DropdownMenu.SubTrigger className={styles.menuItem}>Change stage</DropdownMenu.SubTrigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.SubContent className={styles.menu} sideOffset={4}>
                    {STAGES.filter((s) => s !== 'quote' && s !== job.stage).map((s) => (
                      <DropdownMenu.Item key={s} className={styles.menuItem} onSelect={() => setTo(s)}>
                        {STAGE_LABELS[s]}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.SubContent>
                </DropdownMenu.Portal>
              </DropdownMenu.Sub>
            )}
            {job.flag === 'none' && (
              <DropdownMenu.Item className={styles.menuItem} onSelect={() => setFlag('on_hold')}>
                Put on hold
              </DropdownMenu.Item>
            )}
            {job.flag !== 'none' && (
              <DropdownMenu.Item className={styles.menuItem} onSelect={() => setFlag('none')}>
                {job.flag === 'on_hold' ? 'Take off hold' : 'Reopen job'}
              </DropdownMenu.Item>
            )}
            {job.flag !== 'cancelled' && (
              <DropdownMenu.Item className={`${styles.menuItem} ${styles.menuDanger}`} onSelect={() => setFlag('cancelled')}>
                Cancel job
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <StageDialog job={job} to={to} onClose={() => setTo(null)} onDone={onChanged} />
      <FlagDialog job={job} flag={flag} onClose={() => setFlag(null)} onDone={onChanged} />
    </>
  );
}

import type { QuestionTopic } from '@/data/types';
import { DISCUSSIONS_TAB, openDiscussions, topicChannel } from '@/features/navigation/discussionsTab';
import { requestSection } from '@/features/navigation/swipeOrder';

/**
 * A thread's topic label works like a tag: it opens Discussions, filtered to that topic, with its chip picked. On
 * Community, or on the iPhone with communityMapLook's DISCOVER on Discover, where Discussions now is (discussionsTab).
 */
export function openTopic(topic: QuestionTopic | 'all') {
  requestSection(topicChannel(DISCUSSIONS_TAB), topic);
  openDiscussions();
}

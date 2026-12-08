// A person on Home's "Popular people" rail. A port of the site's
// src/components/PersonCard.tsx: a 110 px circle (a person at a glance, and
// what tells this rail apart from the poster rails), the name on two lines,
// and the role with the title count under it. What it looks like is
// personCardFace.tsx, which the website's static home page draws too.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Animated, Platform, Pressable, type GestureResponderEvent } from 'react-native';
import { PersonCaption, PersonFace, personLabel, personStyles as styles, type PopularPerson } from '~/components/personCardFace';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { haptics } from '~/lib/feel';
import { color } from '~/theme';

export { roleLabel, type PopularPerson } from '~/components/personCardFace';

export function PersonCard({ person }: { person: PopularPerson }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const press = usePressScale(PRESS.person);
  const onPress = (e?: GestureResponderEvent) => {
    (e as unknown as { preventDefault?: () => void } | undefined)?.preventDefault?.();
    press.pop();
    haptics.tap();
    router.push(person.href as never);
  };
  return (
    <Pressable
      {...(Platform.OS === 'web' ? ({ href: person.href } as object) : null)}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="link"
      accessibilityLabel={personLabel(person)}
      style={styles.card}>
      {/* The portrait answers the finger: it sinks while held and pops on the tap. */}
      <Animated.View style={[styles.circle, hovered && { borderColor: color.borderStrong }, { transform: [{ scale: press.scale }] }]}>
        <PersonFace person={person} failed={failed} onError={() => setFailed(true)} />
      </Animated.View>
      <PersonCaption person={person} hovered={hovered} />
    </Pressable>
  );
}

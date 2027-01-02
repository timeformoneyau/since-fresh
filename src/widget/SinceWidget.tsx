import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { palette } from '../theme/tokens';
import { itemLink } from '../domain/links';
import { ROW_HEIGHT, type WidgetRow } from './rows';

const SANS = 'InstrumentSans_500Medium';
const BOLD = 'InstrumentSans_700Bold';

/**
 * The home-screen widget: what's next, soonest first. Tapping a row opens that
 * item; anywhere else opens Since. Drawn by Android, so only the widget
 * library's own components work here.
 */
export default function SinceWidget({ rows, anyItems }: { rows: WidgetRow[]; anyItems: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Since: what's next"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: palette.card,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: 'column',
      }}
    >
      <TextWidget text="What's next" style={{ fontSize: 15, fontFamily: BOLD, color: palette.navy, height: 28 }} />
      {rows.length === 0 && (
        <TextWidget
          text={anyItems ? 'Nothing with a due date yet.' : 'Your list is empty. Tap to add something.'}
          style={{ fontSize: 14, fontFamily: SANS, color: palette.muted }}
        />
      )}
      {rows.map((row) => (
        <FlexWidget
          key={row.id}
          clickAction="OPEN_URI"
          clickActionData={{ uri: itemLink(row.id) }}
          accessibilityLabel={`${row.name}, ${row.when}`}
          style={{ height: ROW_HEIGHT, width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 8 }}
        >
          <FlexWidget style={{ flex: 1 }}>
            <TextWidget text={row.name} maxLines={1} truncate="END" style={{ fontSize: 15, fontFamily: SANS, color: palette.ink }} />
          </FlexWidget>
          <TextWidget
            text={row.when}
            maxLines={1}
            style={{ fontSize: 13, fontFamily: SANS, color: row.due ? palette.amberText : palette.muted }}
          />
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}

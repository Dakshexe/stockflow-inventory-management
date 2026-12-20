import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '../../utils/cn.js';
const variants = cva('btn', {
  variants: {
    variant: {
      default: 'primary',
      outline: 'btn-outline',
      ghost: 'ghost',
      danger: 'danger',
    },
  },
  defaultVariants: { variant: 'default' },
});
export function Button({ asChild = false, variant, className, ...props }) {
  const Tag = asChild ? Slot : 'button';
  return <Tag className={cn(variants({ variant }), className)} {...props} />;
}
